import { useEffect, useRef, useState } from 'react';
import { LoginRequired, Refused, cancelled, type Checkout, type Choice, type Customer, type Order, type PayMethods, type Payment, type PayTab, type Quote, type TabNews } from './checkout';
import { randomId } from './randomId';

export type PayState =
  | { step: 'form'; problem: Refused | null; busy: boolean }
  /** tab: 새 탭에서 결제하는 중, checking: 결과 확인 중, unsure: 결과를 아직 모름, login: 로그인이 풀려 확인하지 못함 */
  | { step: 'tab' | 'checking' | 'unsure' | 'login'; payment: Payment }
  | { step: 'paid'; choice: Choice; bookingId: string; price: number };

/** 결과를 묻는 간격. 점점 늘린다 */
const POLL_MS = 3000;
const MAX_POLL_MS = 15_000;
const longer = (ms: number) => Math.min(ms * 1.5, MAX_POLL_MS);
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const problemOf = (error: unknown): Refused => (error instanceof Refused && (error.code || error.message) ? error : new Refused('FAILED', '연결이 고르지 않아요. 잠시 후 다시 시도해 주세요'));
const FORM: PayState = { step: 'form', problem: null, busy: false };

/** 예약을 만들고 결제를 마칠 때까지. 결과는 늘 서버에 물어 정한다 */
export function usePayment(checkout: Checkout) {
  const [resumed] = useState(checkout.resume);
  const [state, setState] = useState<PayState>(() =>
    resumed ? { step: resumed.payment.newTab && !resumed.problem ? 'tab' : 'checking', payment: resumed.payment } : FORM,
  );
  /** 지금 진행 중인 예약. 끝난 예약의 늦은 응답이 새 결제를 덮지 않게 한다 */
  const active = useRef<string | null>(resumed?.payment.bookingId ?? null);
  const tab = useRef<PayTab | null>(null);
  /** 결제 탭이 알려 온 paymentKey. 같은 소식을 다시 들어도 한 번만 승인한다 */
  const heard = useRef(resumed?.payment.paymentKey);
  /** 만들어졌는지 모르는 예약 요청. 같은 내용이면 같은 키로 보내 두 번 만들지 않는다 */
  const attempt = useRef<{ body: string; key: string } | null>(null);

  const isActive = (payment: Pick<Payment, 'bookingId'>) => active.current === payment.bookingId;
  const show = (step: 'tab' | 'checking' | 'unsure' | 'login', payment: Payment) => {
    if (isActive(payment)) setState({ step, payment });
  };
  const paid = (payment: Pick<Payment, 'bookingId' | 'choice'>, price: number) => {
    if (!isActive(payment)) return;
    active.current = null;
    tab.current?.done();
    checkout.save(null);
    setState({ step: 'paid', choice: payment.choice, bookingId: payment.bookingId, price });
  };
  const failed = (payment: Payment, problem: Refused) => {
    if (!isActive(payment)) return;
    active.current = null;
    tab.current?.stop();
    checkout.save(null);
    setState({ step: 'form', problem, busy: false });
  };

  /** 서버에 한 번 묻는다. 결론이 나 화면을 옮겼으면 done, 너무 자주 물었으면 slow */
  const ask = async (payment: Payment, message?: string): Promise<'done' | 'pending' | 'slow'> => {
    try {
      const { status, price } = await checkout.status(payment);
      if (status === 'pending') return 'pending';
      if (status === 'paid') paid(payment, price);
      else failed(payment, cancelled(message));
    } catch (error) {
      if (error instanceof LoginRequired) show('login', payment);
      else if (error instanceof Refused && error.code === 'BOOKING_NOT_FOUND') {
        // 결제사 인증까지 마쳤으면 결제됐을 수 있다
        if (payment.paymentKey) show('unsure', payment);
        else failed(payment, error);
      } else return error instanceof Refused && error.status === 429 ? 'slow' : 'pending';
    }
    return 'done';
  };
  const look = async (payment: Payment) => {
    let gap = POLL_MS;
    // 너무 자주 물었다는 답은 세지 않고 더 쉬었다 묻는다
    for (let turn = 0, pending = 0; turn < 5 && pending < 3; turn += 1) {
      if (turn) await wait(gap);
      if (!isActive(payment)) return;
      const answer = await ask(payment);
      if (answer === 'done') return;
      if (answer === 'pending') pending += 1;
      if (turn || answer === 'slow') gap = answer === 'slow' ? MAX_POLL_MS : longer(gap);
    }
    show('unsure', payment);
  };
  /** 결제하지 않은 예약을 놓는다. 이미 결제됐으면 완료로 간다 */
  const release = async (payment: Payment, problem: Refused) => {
    show('checking', payment);
    try {
      await checkout.cancel(payment);
      tab.current?.close();
    } catch (error) {
      const code = error instanceof Refused ? error.code : '';
      if (code === 'ALREADY_PAID' || code === 'IN_PROGRESS') return look(payment);
      // 새 탭에서 결제하거나 이미 승인됐을 수 있다. 예약을 놓았는지 모르면 다시 결제하게 두지 않는다
      if (payment.paymentKey || (payment.newTab && code !== 'BOOKING_NOT_FOUND')) return show('unsure', payment);
    }
    failed(payment, problem);
  };
  const lookUnknown = async (payment: Payment) => {
    const next = { ...payment, unknown: true };
    checkout.save(next);
    show('checking', next);
    await look(next);
  };
  const confirm = async (payment: Payment) => {
    show('checking', payment);
    try {
      paid(payment, (await checkout.confirm(payment)).price);
    } catch (error) {
      if (error instanceof LoginRequired) show('login', payment);
      else if (error instanceof Refused && error.code === 'PAYMENT_FAILED') {
        // 다시 결제하게 하기 전에 정말 결제되지 않았는지 한 번 더 본다
        if ((await ask(payment, error.message)) !== 'done') await release(payment, error);
      } else if (error instanceof Refused && error.code === 'CONFIRM_UNKNOWN') await lookUnknown(payment);
      // 응답을 못 받았어도 승인됐을 수 있다
      else await look(payment);
    }
  };
  const check = (payment: Payment) => {
    if (payment.unknown) void lookUnknown(payment);
    else if (payment.paymentKey) void confirm(payment);
    else if (payment.newTab) show('tab', payment);
    else {
      show('checking', payment);
      void look(payment);
    }
  };
  const onNews = (payment: () => Payment | null) => ({ message, paymentKey, unknown }: TabNews) => {
    const now = payment();
    if (!now || !isActive(now)) return;
    if (!paymentKey) return void ask(now, message);
    if (heard.current === paymentKey) return;
    heard.current = paymentKey;
    const authed = { ...now, paymentKey };
    if (unknown) return void lookUnknown(authed);
    checkout.save(authed);
    void confirm(authed);
  };
  const openTab = (payment: () => Payment | null) => checkout.openTab(onNews(payment));

  useEffect(() => {
    if (!resumed) return;
    const { payment, problem } = resumed;
    if (payment.newTab) {
      tab.current = checkout.watchTab(onNews(() => payment));
      tab.current?.send(payment);
    }
    if (problem) void release(payment, problem);
    else if (payment.paymentKey) check(payment);
    else if (!payment.newTab) void release(payment, cancelled());
  }, []);
  useEffect(
    () => () => {
      active.current = null;
      tab.current?.stop();
    },
    [],
  );

  const waiting = state.step === 'tab' ? state.payment : null;
  useEffect(() => {
    if (!waiting) return undefined;
    // 새 탭의 소식은 끊길 수 있어 서버에 계속 묻는다. 돌아왔을 때는 바로 묻는다
    let timer: ReturnType<typeof setTimeout>;
    let live = true;
    const poll = async (gap: number) => {
      const answer = document.hidden ? 'pending' : await ask(waiting);
      if (!live || answer === 'done') return;
      clearTimeout(timer);
      timer = setTimeout(() => void poll(longer(gap)), answer === 'slow' ? MAX_POLL_MS : gap);
    };
    const onVisible = () => {
      if (document.hidden) return;
      clearTimeout(timer);
      void poll(POLL_MS);
    };
    void poll(POLL_MS);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      live = false;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [waiting]);

  /** 누르는 처리 안에서 바로 불러야 새 탭이 막히지 않는다 */
  const start = async (choice: Choice, order: Order, customer: Customer, quote: Quote, methods: PayMethods | null) => {
    const { total } = quote.price;
    const newTab = checkout.newTab && total > 0;
    let payment: Payment | null = null;
    if (newTab) {
      tab.current?.stop();
      tab.current = openTab(() => payment);
      if (!tab.current) return setState({ step: 'form', busy: false, problem: new Refused('POPUP_BLOCKED', '결제할 새 탭이 막혔어요. 브라우저에서 팝업을 허용하고 다시 눌러 주세요') });
    }
    setState({ step: 'form', problem: null, busy: true });
    const booking = { ...order, ...customer, total, agreed: true as const };
    const body = JSON.stringify(booking);
    if (attempt.current?.body !== body) attempt.current = { body, key: randomId() };
    const { key } = attempt.current;
    let lost = false;
    try {
      // 응답을 못 받았으면 같은 키로 한 번 더 보낸다. 이미 만들어졌으면 서버가 처음 응답을 돌려준다
      const created = await checkout.create(booking, key).catch((error: unknown) => {
        if (error instanceof Refused && error.code) throw error;
        lost = true;
        return checkout.create(booking, key);
      });
      attempt.current = null;
      heard.current = undefined;
      active.current = created.bookingId;
      if (created.done) {
        if (newTab) tab.current?.close();
        return paid({ bookingId: created.bookingId, choice }, created.amount);
      }
      const { done, ...order } = created;
      payment = { ...order, variantKey: quote.payment.variantKey, customerName: customer.name, choice, customer, newTab };
    } catch (error) {
      if (newTab) tab.current?.close();
      // 앞 요청이 처리 중(IN_PROGRESS)이면 다시 누를 때 같은 키를 쓴다. 새 키를 쓰면 예약이 둘 잡힌다.
      // DUPLICATE_REQUEST 는 그 키로 이어 갈 수 없다는 뜻이라 새 키로 보낸다
      const code = error instanceof Refused ? error.code : '';
      const unknown = lost || !code || code === 'IN_PROGRESS' || (error as Refused).status >= 500;
      if (!unknown || code === 'DUPLICATE_REQUEST') attempt.current = null;
      return setState({ step: 'form', problem: problemOf(error), busy: false });
    }
    if (payment.amount !== total) return release(payment, new Refused('PRICE_CHANGED'));
    checkout.save(payment);
    if (newTab) {
      tab.current?.send(payment);
      return show('tab', payment);
    }
    try {
      if (!methods) throw new Refused('NO_METHODS', '결제 수단을 불러오지 못했어요. 다시 시도해 주세요');
      const authed = { ...payment, paymentKey: await methods.request(payment) };
      checkout.save(authed);
      await confirm(authed);
    } catch (error) {
      await release(payment, problemOf(error));
    }
  };

  /** 결제 탭을 다시 연다. 막혔으면 false */
  const reopen = (payment: Payment): boolean => {
    tab.current?.stop();
    tab.current = openTab(() => payment);
    tab.current?.send(payment);
    return tab.current !== null;
  };

  return {
    state,
    resumed: resumed?.payment ?? null,
    start,
    reopen,
    check,
    stop: (payment: Payment) => void release(payment, cancelled()),
    reset: () => setState(FORM),
  };
}
export type PaymentFlow = ReturnType<typeof usePayment>;
