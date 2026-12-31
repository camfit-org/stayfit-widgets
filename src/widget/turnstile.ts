/*
 * Cloudflare Turnstile. 예약 만들기 요청에 진짜 브라우저인지 확인한 토큰을 싣는다. 판정은 서버가 한다.
 * 결제 화면에 걸어 두고 미리 토큰을 받는다. 보통은 보이지 않고, 사람 확인이 필요할 때만 그 자리에 확인 칸이 나온다.
 * 스크립트가 막히거나 늦으면 토큰 없이 보낸다. 이 장치의 실패가 예약을 막으면 안 된다
 */
const SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY ?? '';
const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
const TOKEN_WAIT_MS = 8000;
/** 이보다 좁으면 보통 크기의 확인 칸이 잘린다 */
const NORMAL_WIDTH = 300;

export interface TurnstileApi {
  render: (element: HTMLElement, options: Record<string, unknown>) => string | undefined;
  reset: (id: string) => void;
  remove: (id: string) => void;
}
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let loading: Promise<TurnstileApi> | null = null;
const loadTurnstile = (): Promise<TurnstileApi> => {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  loading ??= new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement('script');
    const fail = () => {
      script.remove();
      reject(new Error('Turnstile 을 불러오지 못했습니다'));
    };
    script.src = SCRIPT;
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : fail());
    script.onerror = fail;
    document.head.appendChild(script);
  }).finally(() => {
    loading = null;
  });
  return loading;
};

interface Held {
  draw: () => void;
  reset: (() => void) | null;
  token: string | null;
  /** 토큰은 한 번만 쓸 수 있다. 꺼내 쓴 뒤에는 새로 받아야 한다 */
  used: boolean;
  /** 스크립트를 못 받았다. 누를 때마다 기다리게 하지 않는다 */
  failed: boolean;
  waiters: Set<(token: string | null) => void>;
}

export function createGuard() {
  let held: Held | null = null;

  const again = (now: Held) => {
    now.used = false;
    now.reset?.();
  };
  return {
    /** 확인 칸을 걸어 둔다. 고객이 확인해야 하면 onAsk(true), 마쳤거나 못 하게 됐으면 onAsk(false) */
    mount: (element: HTMLElement, dark: boolean, onAsk: (asking: boolean) => void): (() => void) => {
      if (!SITE_KEY) return () => {};
      let remove = () => {};
      const settle = (token: string | null) => {
        onAsk(false);
        const [first, ...rest] = now.waiters;
        now.waiters.clear();
        // 기다리던 쪽이 있으면 바로 가져간다
        now.token = first ? null : token;
        now.used = Boolean(first && token);
        first?.(token);
        for (const waiter of rest) waiter(null);
      };
      const draw = () => {
        now.failed = false;
        loadTurnstile().then(
          (api) => {
            if (held !== now) return;
            now.failed = false;
            const id = api.render(element, {
              sitekey: SITE_KEY,
              action: 'booking',
              appearance: 'interaction-only',
              size: element.clientWidth >= NORMAL_WIDTH ? 'flexible' : 'compact',
              theme: dark ? 'dark' : 'light',
              'refresh-expired': 'auto',
              callback: settle,
              'expired-callback': () => {
                now.token = null;
              },
              'error-callback': () => settle(null),
              'timeout-callback': () => settle(null),
              'unsupported-callback': () => settle(null),
              'before-interactive-callback': () => onAsk(true),
              'after-interactive-callback': () => onAsk(false),
            });
            if (!id) return;
            now.reset = () => api.reset(id);
            remove = () => api.remove(id);
          },
        ).catch(() => {
          now.failed = true;
          settle(null);
        });
      };
      const now: Held = { draw, reset: null, token: null, used: false, failed: false, waiters: new Set() };
      held = now;
      draw();
      return () => {
        if (held === now) held = null;
        settle(null);
        remove();
      };
    },
    /** 새 토큰 하나. 받을 수 없으면 null */
    take: async (): Promise<string | null> => {
      const now = held;
      if (!now || now.failed) return null;
      if (now.token) {
        const { token } = now;
        now.token = null;
        now.used = true;
        return token;
      }
      return new Promise((resolve) => {
        const done = (token: string | null) => {
          clearTimeout(timer);
          now.waiters.delete(done);
          resolve(token);
        };
        const timer = setTimeout(() => {
          if (!now.reset) now.failed = true;
          done(null);
        }, TOKEN_WAIT_MS);
        now.waiters.add(done);
        if (now.used) again(now);
      });
    },
    /** 다시 누를 때를 위해 미리 새로 받는다 */
    renew: () => {
      if (!held) return;
      if (held.failed && !held.reset) held.draw();
      else if (held.used) again(held);
    },
  };
}
