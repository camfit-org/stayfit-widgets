// @vitest-environment node
import { createHash, createHmac } from 'node:crypto';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { CamfitPartner, type TokenSet } from '.';

const partner = new CamfitPartner({ clientId: 'partner', keyId: 'k1', secret: 'sec', redirectUri: 'https://p.example/cb', apiBase: 'https://api.example', webBase: 'https://web.example' });
const issued = { access_token: 'a2', refresh_token: 'r2', expires_in: 3600, scope: 'profile bookings' };
const old: TokenSet = { accessToken: 'a1', refreshToken: 'r1', expiresAt: 0, scope: 'profile bookings' };
let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchMock = vi.fn(async () => new Response(JSON.stringify(issued)));
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

test('로그인 주소에는 확인값의 해시만 싣고, 돌아온 state 가 다르면 거절한다', async () => {
  const { url, state, codeVerifier } = partner.startLogin();
  const q = new URL(url).searchParams;
  expect([q.get('client_id'), q.get('redirect_uri'), q.get('code_challenge_method'), q.get('state')]).toEqual(['partner', 'https://p.example/cb', 'S256', state]);
  expect(q.get('code_challenge')).toBe(createHash('sha256').update(codeVerifier).digest('base64url'));
  expect(url).not.toContain(codeVerifier);
  await expect(partner.finishLogin({ code: 'c', state: 'x' }, { state, codeVerifier })).rejects.toMatchObject({ code: 'STATE_MISMATCH' });
  expect(await partner.finishLogin({ error: 'access_denied', state }, { state, codeVerifier })).toBeNull();
  expect(fetchMock).not.toHaveBeenCalled();
  expect(await partner.finishLogin({ code: 'c', state }, { state, codeVerifier })).toMatchObject({ accessToken: 'a2', refreshToken: 'r2' });
});

test('쿼리와 본문을 정해진 순서로 서명한다', async () => {
  await partner.get('/bookings', { query: { b: '가 1', a: 2, c: undefined }, tokens: old });
  const [url, { headers }] = fetchMock.mock.calls[0]!;
  expect(url).toBe('https://api.example/partner/server/v1/bookings?a=2&b=%EA%B0%80%201');
  const text = ['CAMFIT-V1', 'GET', '/partner/server/v1/bookings', 'a=2&b=%EA%B0%80%201', createHash('sha256').update('').digest('hex'), headers['X-Camfit-Timestamp'], headers['X-Camfit-Nonce']].join('\n');
  expect(headers['X-Camfit-Signature']).toBe(createHmac('sha256', 'sec').update(text).digest('hex'));
  expect(headers['X-Camfit-User-Token']).toBe('a1');
});

test('동시에 여러 번 불러도 한 번만 갱신하고, 남은 시간이 있으면 갱신하지 않는다', async () => {
  const save = vi.fn();
  const [a, b] = await Promise.all([partner.freshTokens(old, save), partner.freshTokens(old, save)]);
  expect([a, fetchMock.mock.calls.length, save.mock.calls.length]).toEqual([b, 1, 1]);
  const fresh = { ...old, expiresAt: Date.now() + 600_000 };
  expect(await partner.freshTokens(fresh, save)).toBe(fresh);
});

test('거절되면 상태와 코드를 담은 오류를 던진다', async () => {
  fetchMock.mockResolvedValue(new Response('{"code":"API_NOT_ENABLED","message":"x"}', { status: 403 }));
  await expect(partner.userInfo(old)).rejects.toMatchObject({ status: 403, code: 'API_NOT_ENABLED' });
});
