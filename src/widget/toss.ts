import { Refused, cancelled, type PayMethods, type PayOrder } from '../components';

/*
 * 토스페이먼츠 결제위젯. 위젯과 결제 탭이 함께 쓴다.
 * 클라이언트 키는 공개 값이다. 빌드할 때 박는다
 */
const CLIENT_KEY = import.meta.env.VITE_TOSS_CLIENT_KEY ?? '';
const SCRIPT = 'https://js.tosspayments.com/v2/standard';
export const PAYABLE = CLIENT_KEY !== '';

interface TossWidgets {
  setAmount: (amount: { currency: 'KRW'; value: number }) => Promise<void>;
  renderPaymentMethods: (options: { selector: string; variantKey: string }) => Promise<{ destroy: () => Promise<void> }>;
  requestPayment: (options: { orderId: string; orderName: string; customerName: string; successUrl: string; failUrl: string; windowTarget: 'self' }) => Promise<unknown>;
}
export interface TossPayments {
  (clientKey: string): { widgets: (options: { customerKey: string }) => TossWidgets };
  ANONYMOUS: string;
}
declare global {
  interface Window {
    TossPayments?: TossPayments;
  }
}

let loading: Promise<void> | null = null;
async function loadToss(): Promise<TossPayments> {
  if (!window.TossPayments) {
    loading ??= new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = SCRIPT;
      script.onload = () => resolve();
      script.onerror = () => {
        script.remove();
        reject(new Error('토스페이먼츠를 불러오지 못했습니다'));
      };
      document.head.appendChild(script);
    }).finally(() => {
      loading = null;
    });
    await loading;
  }
  if (!window.TossPayments) throw new Error('토스페이먼츠를 불러오지 못했습니다');
  return window.TossPayments;
}

let drawn = 0;
/** 결제 수단을 그린다. returnTo 는 결제를 마치거나 그만뒀을 때 돌아올 주소 */
export async function renderToss(element: HTMLElement, amount: number, variantKey: string, returnTo: string): Promise<PayMethods> {
  const TossPayments = await loadToss();
  const widgets = TossPayments(CLIENT_KEY).widgets({ customerKey: TossPayments.ANONYMOUS });
  await widgets.setAmount({ currency: 'KRW', value: amount });
  const box = document.createElement('div');
  box.id = `cf-pay-methods-${(drawn += 1)}`;
  element.replaceChildren(box);
  const methods = await widgets.renderPaymentMethods({ selector: `#${box.id}`, variantKey });
  return {
    request: async ({ paymentId, orderName, customerName }) => {
      try {
        // 이 화면이 통째로 결제사 화면으로 바뀐다. 결과는 returnTo 로 새로 켜진 화면이 받는다
        await widgets.requestPayment({ orderId: paymentId, orderName, customerName, successUrl: returnTo, failUrl: returnTo, windowTarget: 'self' });
      } catch (error) {
        const { code, message } = error as { code?: string; message?: string };
        throw refusedByToss(code, message);
      }
      return new Promise<never>(() => {});
    },
    remove: () => {
      box.remove();
      void methods.destroy().catch(() => {});
    },
  };
}

const refusedByToss = (code = '', message = ''): Refused =>
  code === 'USER_CANCEL' || code === 'PAY_PROCESS_CANCELED' ? cancelled() : new Refused('PAYMENT_FAILED', message.slice(0, 200) || '결제하지 못했어요. 다시 시도해 주세요');

export interface TossReturn {
  /** 어느 위젯이 떠났는지 */
  slot: string;
  paymentKey: string | null;
  orderId: string | null;
  amount: string | null;
  problem: Refused | null;
}
/** 결제사에서 돌아왔으면 결과를 읽고 주소에서 지운다 */
export function takeReturn(): TossReturn | null {
  const query = new URLSearchParams(location.search);
  const slot = query.get('pay');
  if (!slot) return null;
  history.replaceState(null, '', location.pathname);
  const code = query.get('code');
  return { slot, paymentKey: query.get('paymentKey'), orderId: query.get('orderId'), amount: query.get('amount'), problem: code === null ? null : refusedByToss(code, query.get('message') ?? '') };
}

/** 돌아온 결과가 이 결제의 것인지 본다. 주문 번호나 금액이 다르면 승인하지 않는다 */
export function readReturn({ paymentKey, orderId, amount, problem }: TossReturn, order: PayOrder): { paymentKey: string } | { problem: Refused } {
  if (problem) return { problem };
  if (!paymentKey) return { problem: cancelled() };
  if (orderId !== order.paymentId || amount !== String(order.amount)) return { problem: new Refused('MISMATCH', '결제 정보가 달라 결제하지 않았어요. 다시 시도해 주세요') };
  return { paymentKey };
}
