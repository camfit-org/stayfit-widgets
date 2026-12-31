import { LoginRequired, Refused, type Checkout, type PayTab, type Payment, type TabNews } from '../components';
import { randomId } from '../components/randomId';
import { isFromPayTab, type ToWidget } from '../protocol';
import { themeVars } from '../theme';
import { WEB_ORIGIN, bookingStatus, cancelBooking, confirmPayment, createBooking, quoteOrder, type Auth } from './api';
import { openLogin, saveToken, savedToken } from './login';
import type { ToPayTab } from './ticket';
import { PAYABLE, readReturn, renderToss, takeReturn } from './toss';
import { createGuard } from './turnstile';

type Start = Extract<ToWidget, { kind: 'start' }>;
interface Deps {
  start: () => Start;
  withSession: <T>(call: (session: string) => Promise<T>) => Promise<T>;
  /** 파트너 페이지의 SDK 에게 새 세션을 받는다 */
  renew: () => Promise<void>;
  /** 이 iframe 이 결제사 화면으로 바뀌기 직전에 true, 떠나지 못했으면 false */
  onLeave: (on: boolean) => void;
}

/*
 * 진행 중인 결제는 이 iframe 의 sessionStorage 에 둔다. 결제사에 다녀오면 iframe 이 새로 켜지기 때문이다.
 * 같은 페이지의 위젯끼리 저장소를 함께 쓰므로 위젯마다 다른 이름(slot)을 붙여 서로 이어받지 않게 한다
 */
export const PAYMENT_KEY = 'camfit-payment:';

const isMobile = (): boolean => /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const canStore = (): boolean => {
  try {
    sessionStorage.setItem(`${PAYMENT_KEY}test`, '1');
    sessionStorage.removeItem(`${PAYMENT_KEY}test`);
    return true;
  } catch {
    return false;
  }
};

export function createCheckout({ start, withSession, renew, onLeave }: Deps): Checkout {
  const returned = takeReturn();
  // SDK 가 iframe 마다 다른 이름을 준다. 예전 SDK 라 이름이 없으면 이번에만 쓰는 값을 만든다
  const slot = returned?.slot ?? (window.name || randomId());
  const key = `${PAYMENT_KEY}${slot}`;
  const guard = createGuard();
  let stopLogin: (() => void) | null = null;

  const save = (payment: Payment | null) => {
    try {
      if (payment) sessionStorage.setItem(key, JSON.stringify({ clientId: start().clientId, payment }));
      else sessionStorage.removeItem(key);
    } catch {
      // 저장이 막힌 브라우저는 결제 탭을 쓴다. 이 화면은 그대로 있어 이어 갈 것이 없다
    }
  };
  const saved = (): Payment | null => {
    try {
      const { clientId, payment } = JSON.parse(sessionStorage.getItem(key) ?? 'null') as { clientId: string; payment: Payment };
      return clientId === start().clientId ? payment : null;
    } catch {
      return null;
    }
  };
  const asUser = <T>(call: (auth: Auth) => Promise<T>): Promise<T> =>
    withSession(async (session) => {
      const { clientId } = start();
      const token = savedToken(clientId);
      if (!token) throw new LoginRequired();
      try {
        return await call({ session, token });
      } catch (error) {
        if (error instanceof LoginRequired && savedToken(clientId) === token) saveToken(clientId, null);
        throw error;
      }
    });

  /** 결제 탭과 말을 주고받는다. known 이 null 이면 먼저 말을 건 캠핏 탭을 상대로 삼는다 */
  const connect = (known: Window | null, onNews: (news: TabNews) => void): PayTab => {
    let tab = known;
    let payment: Payment | null = null;
    let finished = false;
    let preparing = false;
    /** 이 탭에 마지막으로 준 세션 */
    let given: string | null = null;
    const say = (message: ToPayTab) => tab?.postMessage(message, location.origin);
    const give = async (refused?: string) => {
      if (preparing) return;
      preparing = true;
      // 카드사 앱에 다녀오는 동안 끝나지 않게, 주기 직전에 새로 받는다. 못 받으면 가진 것을 준다
      if (given === null || refused === given) await renew().catch(() => {});
      preparing = false;
      const { clientId, session, theme } = start();
      const token = savedToken(clientId);
      if (!payment || !token || finished) return;
      given = session;
      const { bookingId, paymentId, amount, orderName, expiresAt, variantKey, customerName } = payment;
      // 결제 탭의 바탕은 늘 밝다
      say({ source: 'camfit-pay-ticket', session, token, vars: themeVars({ ...theme, dark: false }), order: { bookingId, paymentId, amount, orderName, expiresAt, variantKey, customerName } });
    };
    const onMessage = ({ source, origin, data }: MessageEvent) => {
      if (origin !== location.origin || !isFromPayTab(data) || (tab && source !== tab)) return;
      tab = source as Window;
      if (!payment) return data.kind === 'hello' ? say({ source: 'camfit-pay-wait' }) : undefined;
      if (finished) return say({ source: 'camfit-pay-paid', paymentId: payment.paymentId });
      if (data.kind === 'hello') return void give(data.session);
      if (!data.paymentId || data.paymentId === payment.paymentId) onNews(data);
    };
    const stop = () => window.removeEventListener('message', onMessage);
    window.addEventListener('message', onMessage);
    return {
      send: (next) => {
        payment = next;
      },
      close: () => {
        stop();
        tab?.close();
      },
      done: () => {
        finished = true;
        if (payment) say({ source: 'camfit-pay-paid', paymentId: payment.paymentId });
      },
      stop,
    };
  };

  return {
    login: (done) => {
      const { clientId } = start();
      stopLogin?.();
      stopLogin = null;
      if (savedToken(clientId)) {
        done();
        return true;
      }
      // 받은 토큰을 저장하면 같은 페이지의 예약 내역과 쿠폰도 로그인한 것으로 안다
      stopLogin = openLogin(clientId, (token) => {
        saveToken(clientId, token);
        done();
      });
      return stopLogin !== null;
    },
    quote: (order) => asUser((auth) => quoteOrder(auth, order)),
    create: async (booking, idempotencyKey) => {
      const send = (nonce: () => Promise<string | null>) => asUser(async (auth) => createBooking(auth, booking, idempotencyKey, await nonce()));
      try {
        return await send(guard.take).catch(async (error: unknown) => {
          if (!(error instanceof Refused && error.code === 'SECURITY_CHECK_FAILED')) throw error;
          // 토큰이 낡았을 수 있다. 새 토큰으로 한 번만 다시 보낸다
          const fresh = await guard.take();
          if (!fresh) throw error;
          return send(async () => fresh);
        });
      } catch (error) {
        guard.renew();
        throw error;
      }
    },
    guard: (element, onAsk) => guard.mount(element, start().theme.dark === true, onAsk),
    confirm: (order) => asUser((auth) => confirmPayment(auth, order)),
    cancel: (order) => asUser((auth) => cancelBooking(auth, order)),
    status: (order) => asUser((auth) => bookingStatus(auth, order)),
    payable: PAYABLE,
    // 저장이 막혀 있으면 결제사에 다녀온 뒤 이어 갈 수 없어 PC 에서도 새 탭을 쓴다
    newTab: isMobile() || !canStore(),
    renderMethods: async (element, amount, variantKey) => {
      const methods = await renderToss(element, amount, variantKey, `${location.origin}${location.pathname}?pay=${encodeURIComponent(slot)}`);
      return {
        ...methods,
        request: async (order) => {
          onLeave(true);
          try {
            return await methods.request(order);
          } catch (error) {
            onLeave(false);
            throw error;
          }
        },
      };
    },
    openTab: (onNews) => {
      const tab = window.open(new URL('pay.html', location.href), `camfit-pay-${slot}`);
      return tab && connect(tab, onNews);
    },
    watchTab: (onNews) => connect(null, onNews),
    save,
    resume: () => {
      const payment = saved();
      if (!payment) return null;
      if (!returned) return { payment, problem: null };
      const result = readReturn(returned, payment);
      if ('problem' in result) return { payment, problem: result.problem };
      const authed = { ...payment, paymentKey: result.paymentKey };
      save(authed);
      return { payment: authed, problem: null };
    },
    bookingLink: (bookingId) => `${WEB_ORIGIN}/reservation/result/${encodeURIComponent(bookingId)}`,
    bookingsLink: `${WEB_ORIGIN}/mypage/reservation`,
  };
}
