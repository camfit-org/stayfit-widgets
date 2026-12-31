import { useCallback, useEffect, useRef, useState } from 'react';
import { PayMethodPicker, Refused, Skeleton, type PayMethods } from '../components';
import { won } from '../components/format';
import type { FromPayTab } from '../protocol';
import { SessionExpired, WEB_ORIGIN, bookingStatus, cancelBooking, confirmPayment } from '../widget/api';
import { isToPayTab, type PayTicket, type ToPayTab } from '../widget/ticket';
import { PAYABLE, readReturn, renderToss, takeReturn } from '../widget/toss';

/*
 * 모바일 결제 탭. 모바일에서는 iframe 안에서 결제할 수 없어 위젯이 이 화면을 새 탭으로 연다.
 * 카드사 앱에 다녀오면 위젯과 끊길 수 있어, 필요한 값을 받아 두고 승인까지 여기서 마친다. 위젯은 서버에 물어 결과를 안다
 */
type View =
  | { kind: 'loading' | 'checking' | 'unsure' }
  | { kind: 'pay'; problem: string | null }
  | { kind: 'end'; text: string };

const KEY = 'camfit-pay-ticket';
const HELLO_MS = 500;
/** 위젯이 예약을 만드는 가장 긴 시간(사람 확인, 두 번 보내기)보다 길게 */
const MAKING_WAIT_MS = 180_000;
/** 이미 만든 예약의 값을 다시 받는 시간. 위젯이 새 세션을 받는 시간보다 길게 */
const AGAIN_WAIT_MS = 12_000;
/** 결과를 모르는 동안 위젯에 다시 알리는 간격 */
const NEWS_MS = 15_000;
const LOST = '결제 정보를 받지 못했어요. 이 탭을 닫고 원래 페이지에서 다시 시도해 주세요';

const kept = (): PayTicket | null => {
  try {
    const ticket: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
    return isToPayTab(ticket) && ticket.source === 'camfit-pay-ticket' ? ticket : null;
  } catch {
    return null;
  }
};
const keep = (ticket: PayTicket | null) => {
  try {
    if (ticket) sessionStorage.setItem(KEY, JSON.stringify(ticket));
    else sessionStorage.removeItem(KEY);
  } catch {
    // 저장이 막혀 있으면 결제사에서 돌아온 뒤 이어 갈 수 없다. 그때는 원래 페이지로 돌아가라고 안내한다
  }
};
const tell = (message: FromPayTab) => {
  try {
    (window.opener as Window | null)?.postMessage(message, location.origin);
  } catch {
    // 위젯과 끊겼다. 위젯이 서버에 물어 결과를 안다
  }
};

const listen = (on: (message: ToPayTab) => void): (() => void) => {
  const onMessage = ({ source, origin, data }: MessageEvent) => {
    if (source === window.opener && origin === location.origin && isToPayTab(data)) on(data);
  };
  window.addEventListener('message', onMessage);
  return () => window.removeEventListener('message', onMessage);
};
/** 위젯에게 결제할 것을 받는다. 위젯이 예약을 만드는 동안 거듭 묻는다. before 는 전에 받은 것 */
const askTicket = (before: PayTicket | null): Promise<PayTicket | null> =>
  new Promise((resolve) => {
    let left = before ? AGAIN_WAIT_MS : MAKING_WAIT_MS;
    let making = !before;
    const finish = (ticket: PayTicket | null) => {
      clearInterval(timer);
      stop();
      resolve(ticket);
    };
    const stop = listen((message) => {
      if (message.source === 'camfit-pay-ticket') finish(message);
      else if (message.source === 'camfit-pay-wait' && !making) {
        making = true;
        left = MAKING_WAIT_MS;
      }
    });
    const hello = () => {
      if (!window.opener || (window.opener as Window).closed || left <= 0) return finish(null);
      left -= HELLO_MS;
      tell({ source: 'camfit-pay', kind: 'hello', session: before?.session });
    };
    const timer = setInterval(hello, HELLO_MS);
    hello();
  });

export function Pay() {
  const [view, setView] = useState<View>({ kind: 'loading' });
  const [ticket, setTicket] = useState<PayTicket | null>(null);
  const [methods, setMethods] = useState<PayMethods | null>(null);
  const [busy, setBusy] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  const held = useRef<PayTicket | null>(null);
  /** 끝난 뒤에 온 늦은 응답이 화면을 되돌리지 않게 한다 */
  const ended = useRef(false);

  const go = (next: View) => {
    if (!ended.current) setView(next);
  };
  const hold = (next: PayTicket) => {
    if (ended.current) return;
    held.current = next;
    keep(next);
    setTicket(next);
  };
  const news = (more: { message?: string; paymentKey?: string; unknown?: boolean }) => tell({ source: 'camfit-pay', kind: 'news', paymentId: held.current?.order.paymentId, ...more });
  const end = (text: string, message?: string) => {
    if (ended.current) return;
    go({ kind: 'end', text });
    ended.current = true;
    keep(null);
    news({ message });
  };
  const paid = () => end('결제를 마쳤어요. 이 탭을 닫고 원래 페이지로 돌아가 주세요');

  /** 가진 값으로 서버를 부른다. 세션이 끝났으면 위젯에게 새로 받아 한 번만 다시 부른다 */
  const call = async <T,>(send: (now: PayTicket) => Promise<T>): Promise<T> => {
    const now = held.current!;
    try {
      return await send(now);
    } catch (error) {
      if (!(error instanceof SessionExpired)) throw error;
      const fresh = await askTicket(now);
      if (fresh?.order.paymentId !== now.order.paymentId) throw error;
      const next = { ...fresh, order: held.current!.order };
      hold(next);
      return send(next);
    }
  };
  /** 서버에 묻는다. 결론이 났으면 true */
  const settled = async (): Promise<boolean> => {
    try {
      const { status } = await call((now) => bookingStatus(now, now.order));
      if (status === 'paid') paid();
      else if (status === 'cancelled') end('예약이 취소됐어요. 이 탭을 닫고 원래 페이지에서 다시 시도해 주세요');
      return status !== 'pending';
    } catch {
      return false;
    }
  };
  const release = async (message: string) => {
    go({ kind: 'checking' });
    try {
      await call((now) => cancelBooking(now, now.order));
    } catch (error) {
      if (error instanceof Refused && (error.code === 'ALREADY_PAID' || error.code === 'IN_PROGRESS')) {
        if (!(await settled())) go({ kind: 'unsure' });
        return;
      }
      if (held.current!.order.paymentKey) return go({ kind: 'unsure' });
      // 놓지 못했으면 위젯에서 그만두거나 시간이 지나면 풀린다
    }
    end(`${message}. 이 탭을 닫고 원래 페이지에서 다시 결제할 수 있어요`, message);
  };
  const approve = async (): Promise<void> => {
    go({ kind: 'checking' });
    try {
      await call((now) => confirmPayment(now, now.order));
      return paid();
    } catch (error) {
      if (error instanceof Refused && error.code === 'CONFIRM_UNKNOWN') hold({ ...held.current!, order: { ...held.current!.order, unknown: true } });
      // 거절됐어도 다시 결제하게 하기 전에 정말 결제되지 않았는지 한 번 더 본다. 응답을 못 받았어도 승인됐을 수 있다
      if (await settled()) return;
      if (error instanceof Refused && error.code === 'PAYMENT_FAILED') return release(error.message.replace(/\.$/, '') || '결제하지 못했어요');
    }
    go({ kind: 'unsure' });
  };
  const recheck = async (): Promise<void> => {
    const { paymentKey, unknown } = held.current!.order;
    if (paymentKey && !unknown) return approve();
    go({ kind: 'checking' });
    if (!(await settled())) go({ kind: 'unsure' });
  };

  useEffect(() => {
    const returned = takeReturn();
    void (async () => {
      const before = kept();
      if (returned) {
        if (!before) return go({ kind: 'end', text: LOST });
        hold(before);
        const result = readReturn(returned, before.order);
        if ('problem' in result) {
          if (result.problem.code === 'MISMATCH') return release('결제 정보가 달라 결제하지 않았어요');
          return go({ kind: 'pay', problem: result.problem.message });
        }
        hold({ ...before, order: { ...before.order, paymentKey: result.paymentKey } });
        return approve();
      }
      const fresh = (await askTicket(before)) ?? before;
      if (!fresh) return go({ kind: 'end', text: LOST });
      // 인증까지 마친 결제를 새로 고쳤으면 다시 결제하지 않고 승인을 잇는다
      if (before?.order.paymentKey && before.order.paymentId === fresh.order.paymentId) {
        hold({ ...fresh, order: before.order });
        return recheck();
      }
      hold(fresh);
      if (!(await settled())) go({ kind: 'pay', problem: null });
    })();
    // 결제사 화면에서 뒤로 오면 떠날 때의 화면이 그대로 되살아난다. 그사이 결제됐을 수 있어 다시 묻는다
    const onShow = async ({ persisted }: PageTransitionEvent) => {
      if (!persisted || !held.current || ended.current) return;
      setBusy(false);
      const latest = kept();
      if (latest?.order.paymentId === held.current.order.paymentId) hold(latest);
      if (held.current.order.paymentKey) return recheck();
      go({ kind: 'checking' });
      if (!(await settled())) go({ kind: 'pay', problem: null });
    };
    const stop = listen((message) => {
      if (message.source === 'camfit-pay-paid' && message.paymentId === (held.current ?? kept())?.order.paymentId) paid();
    });
    window.addEventListener('pageshow', onShow);
    return () => {
      stop();
      window.removeEventListener('pageshow', onShow);
    };
  }, []);
  // 여기서 확인하지 못하면 위젯이 이어서 승인하게 한다. 위젯이 새로 켜졌을 수 있어 거듭 알린다. 두 번 승인해도 한 번만 결제된다
  useEffect(() => {
    if (view.kind !== 'unsure') return undefined;
    const again = () => news({ paymentKey: held.current?.order.paymentKey, unknown: held.current?.order.unknown });
    again();
    const timer = setInterval(again, NEWS_MS);
    return () => clearInterval(timer);
  }, [view.kind]);
  useEffect(() => title.current?.focus(), [view.kind]);

  const render = useCallback((element: HTMLElement, amount: number, variantKey: string) => renderToss(element, amount, variantKey, `${location.origin}${location.pathname}?pay=tab`), []);
  const pay = async () => {
    if (!methods || !ticket) return;
    setBusy(true);
    try {
      await methods.request(ticket.order);
    } catch (error) {
      setBusy(false);
      setView({ kind: 'pay', problem: error instanceof Refused ? error.message : '결제하지 못했어요. 다시 시도해 주세요' });
    }
  };

  const close = (
    <button type="button" className="cf-button cf-button--line" onClick={() => window.close()}>
      이 탭 닫기
    </button>
  );
  return (
    <main className="cf-root cf-pay" style={ticket?.vars}>
      <div className="cf-summary">
        <h2 ref={title} tabIndex={-1}>{view.kind === 'pay' ? '결제' : '결제 확인'}</h2>
        {view.kind === 'loading' && <><p className="cf-sub" role="status">결제를 준비하고 있어요</p><Skeleton /></>}
        {view.kind === 'checking' && <div className="cf-notice" role="status"><p>결제 결과를 확인하고 있어요. 잠시만 기다려 주세요</p></div>}
        {view.kind === 'end' && <div className="cf-notice" role="status"><p>{view.text}</p>{close}</div>}
        {view.kind === 'unsure' && ticket && (
          <div className="cf-notice" role="alert">
            <p>결제 결과를 아직 확인하지 못했어요. 다시 결제하지 말고, 여기서 다시 확인하거나 원래 페이지에서 확인해 주세요</p>
            <button type="button" className="cf-button" onClick={() => void recheck()}>다시 확인하기</button>
            <a className="cf-link" href={`${WEB_ORIGIN}/mypage/reservation`} target="_blank" rel="noopener noreferrer">캠핏 예약 내역 보기</a>
            {close}
          </div>
        )}
        {view.kind === 'pay' && ticket && (
          <>
            {view.problem && <div className="cf-notice" role="alert"><p>{view.problem}</p></div>}
            <div className="cf-card cf-policy">
              <dl>
                <div><dt>예약</dt><dd>{ticket.order.orderName}</dd></div>
                <div className="cf-summary__total"><dt>결제할 금액</dt><dd>{won(ticket.order.amount)}</dd></div>
              </dl>
            </div>
            <h3>결제 수단</h3>
            {PAYABLE ? (
              <PayMethodPicker render={render} amount={ticket.order.amount} variantKey={ticket.order.variantKey} onReady={setMethods} />
            ) : (
              <p className="cf-sub">지금은 결제할 수 없어요. 잠시 후 다시 이용해 주세요</p>
            )}
            <button type="button" className="cf-button" disabled={!methods || busy} onClick={() => void pay()}>{busy ? '진행 중' : `${won(ticket.order.amount)} 결제하기`}</button>
            <button type="button" className="cf-link" disabled={busy} onClick={() => void release('결제를 마치지 않았어요')}>결제 그만두기</button>
          </>
        )}
      </div>
    </main>
  );
}
