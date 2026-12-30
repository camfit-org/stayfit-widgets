import { createHash, createHmac, randomBytes } from 'node:crypto';

/**
 * 파트너 서버용 모듈. 요청 서명, 캠핏 로그인(OAuth), 토큰 갱신을 대신한다.
 * 비밀 키를 쓰므로 브라우저 코드에 넣지 않는다.
 */

export interface CamfitOptions {
  /** 파트너 코드(OAuth client_id) */
  clientId: string;
  keyId: string;
  secret: string;
  redirectUri: string;
  /** 시험용. 적지 않으면 운영 주소를 쓴다 */
  apiBase?: string;
  webBase?: string;
}
export type Scope = 'profile' | 'bookings';
export interface TokenSet {
  accessToken: string;
  refreshToken: string;
  /** access token 만료 시각(밀리초) */
  expiresAt: number;
  scope: string;
}
export interface UserInfo {
  /** 이 파트너에서만 쓰는 사용자 식별자. 바뀌지 않는다 */
  sub: string;
  nickname?: string | null;
}
type Query = Record<string, string | number | undefined>;

export class CamfitError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'CamfitError';
  }
}

const EXPIRY_MARGIN_MS = 60_000;
const sha256 = (text: string, encoding: 'hex' | 'base64url') => createHash('sha256').update(text, 'utf8').digest(encoding);

const sortKeys = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value === null || typeof value !== 'object') return value;
  const source = value as Record<string, unknown>;
  return Object.fromEntries(Object.keys(source).sort().filter((k) => source[k] !== undefined).map((k) => [k, sortKeys(source[k])]));
};

export class CamfitPartner {
  readonly #options: Required<CamfitOptions>;
  readonly #refreshing = new Map<string, Promise<TokenSet>>();

  constructor(options: CamfitOptions) {
    this.#options = { apiBase: 'https://api.camfit.co.kr', webBase: 'https://camfit.co.kr', ...options };
  }

  /** 로그인 시작. state 와 codeVerifier 를 고객의 서버 세션에 저장한 뒤 url 로 이동시킨다 */
  startLogin(scopes: Scope[] = ['profile', 'bookings']): { url: string; state: string; codeVerifier: string } {
    const state = randomBytes(24).toString('base64url');
    const codeVerifier = randomBytes(48).toString('base64url');
    const url = new URL('/oauth/authorize', this.#options.webBase);
    url.search = new URLSearchParams({
      client_id: this.#options.clientId,
      redirect_uri: this.#options.redirectUri,
      response_type: 'code',
      scope: scopes.join(' '),
      state,
      code_challenge: sha256(codeVerifier, 'base64url'),
      code_challenge_method: 'S256',
    }).toString();
    return { url: url.toString(), state, codeVerifier };
  }

  /** redirect URI 로 돌아온 요청을 처리한다. 고객이 취소했으면 null */
  async finishLogin(query: { code?: string; state?: string; error?: string }, saved: { state: string; codeVerifier: string }): Promise<TokenSet | null> {
    if (!query.state || query.state !== saved.state) throw new CamfitError(400, 'STATE_MISMATCH', '로그인 요청이 일치하지 않습니다');
    if (query.error === 'access_denied') return null;
    if (query.error || !query.code) throw new CamfitError(400, query.error ?? 'CODE_MISSING', '캠핏 로그인에 실패했습니다');
    return this.#token({ grant_type: 'authorization_code', code: query.code, redirect_uri: this.#options.redirectUri, code_verifier: saved.codeVerifier });
  }

  /**
   * 바로 쓸 수 있는 토큰을 돌려준다. 만료가 가까우면 갱신하고 save 로 새 토큰을 저장하게 한다.
   * 같은 토큰을 동시에 여러 번 갱신하지 않는다. CamfitError invalid_grant 가 나면 다시 로그인해야 한다
   */
  async freshTokens(tokens: TokenSet, save: (next: TokenSet) => Promise<void> | void): Promise<TokenSet> {
    if (tokens.expiresAt - Date.now() > EXPIRY_MARGIN_MS) return tokens;
    const key = tokens.refreshToken;
    let running = this.#refreshing.get(key);
    if (!running) {
      running = (async () => {
        const next = await this.#token({ grant_type: 'refresh_token', refresh_token: key });
        await save(next);
        return next;
      })().finally(() => this.#refreshing.delete(key));
      this.#refreshing.set(key, running);
    }
    return running;
  }

  userInfo(tokens: TokenSet): Promise<UserInfo> {
    return this.get<UserInfo>('/oauth/userinfo', { tokens });
  }

  async logout(tokens: TokenSet): Promise<void> {
    await this.post('/oauth/revoke', { token: tokens.refreshToken });
  }

  /** 파트너 API 조회. path 는 /partner/server/v1 뒤의 경로다. 예: get('/bookings', { tokens }) */
  get<T>(path: string, { query, tokens }: { query?: Query; tokens?: TokenSet } = {}): Promise<T> {
    return this.#request<T>('GET', path, { query, tokens });
  }

  /** 파트너 API 실행. 예약처럼 한 번만 처리돼야 하는 요청은 idempotencyKey 를 준다 */
  post<T>(path: string, body: unknown, { tokens, idempotencyKey }: { tokens?: TokenSet; idempotencyKey?: string } = {}): Promise<T> {
    return this.#request<T>('POST', path, { body, tokens, idempotencyKey });
  }

  async #token(body: Record<string, string>): Promise<TokenSet> {
    const t = await this.post<{ access_token: string; refresh_token: string; expires_in: number; scope: string }>('/oauth/token', body);
    return { accessToken: t.access_token, refreshToken: t.refresh_token, expiresAt: Date.now() + t.expires_in * 1000, scope: t.scope };
  }

  async #request<T>(method: 'GET' | 'POST', path: string, input: { query?: Query; body?: unknown; tokens?: TokenSet; idempotencyKey?: string }): Promise<T> {
    const fullPath = `/partner/server/v1${path}`;
    const query = Object.entries(input.query ?? {})
      .filter((pair): pair is [string, string | number] => pair[1] !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
      .join('&');
    // JSON.stringify 를 한 번 거쳐 날짜처럼 글자로 바뀌는 값을 서버가 받을 모양으로 맞춘다
    const canonical = method === 'POST' ? JSON.stringify(sortKeys(JSON.parse(JSON.stringify(input.body ?? {})))) : '';
    const bodyHash = sha256(canonical === '{}' ? '' : canonical, 'hex');
    const timestamp = String(Date.now());
    const nonce = randomBytes(18).toString('base64url');
    const signature = createHmac('sha256', this.#options.secret)
      .update(['CAMFIT-V1', method, fullPath, query, bodyHash, timestamp, nonce].join('\n'), 'utf8')
      .digest('hex');
    const res = await fetch(`${this.#options.apiBase}${fullPath}${query && `?${query}`}`, {
      method,
      headers: {
        'X-Camfit-Key-Id': this.#options.keyId,
        'X-Camfit-Timestamp': timestamp,
        'X-Camfit-Nonce': nonce,
        'X-Camfit-Content-Sha256': bodyHash,
        'X-Camfit-Signature': signature,
        ...(method === 'POST' && { 'Content-Type': 'application/json' }),
        ...(input.tokens && { 'X-Camfit-User-Token': input.tokens.accessToken }),
        ...(input.idempotencyKey && { 'Idempotency-Key': input.idempotencyKey }),
      },
      ...(method === 'POST' && { body: canonical }),
    });
    const text = await res.text();
    let data: unknown = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      // JSON 이 아닌 응답(점검 화면 등)은 아래에서 상태 코드로 처리한다
    }
    if (!res.ok || data === null) {
      const error = (data ?? {}) as { code?: string; message?: string };
      throw new CamfitError(res.status, error.code ?? 'UNEXPECTED_RESPONSE', error.message ?? '캠핏이 요청을 처리하지 못했습니다');
    }
    return data as T;
  }
}
