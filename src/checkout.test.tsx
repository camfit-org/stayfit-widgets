import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { longDate } from './components/format';
import { placeDetail, places, quoteOf, stayOf } from './guide/samples';
import { Pay } from './pay/Pay';
import { App } from './widget/App';
import { saveToken } from './widget/login';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const click = async (element: HTMLElement) => {
  fireEvent.click(element);
  await settle();
  await settle();
};
const text = () => document.body.textContent!;
const heading = (name: string) => screen.queryByRole('heading', { name }) !== null;

interface Call { path: string; method: string; body: Record<string, unknown> | null; headers: Record<string, string> }
let calls: Call[];
/** 먼저 답하면 그것을 쓴다. 던지면 응답을 못 받은 것이다 */
let answer: (call: Call) => Response | null;
const of = (path: string) => calls.filter((call) => call.path === path);
const requestPayment = vi.fn();
/** Turnstile 이 받은 설정. 시험에서 확인 칸이 뜬 것처럼 부른다 */
let turnstile: Record<string, unknown> & { callback: (token: string) => void; 'before-interactive-callback': () => void };
let tokens: number;
/** false 면 토큰을 주지 않는다 */
let gives: boolean;
let told: { mock: { calls: unknown[][] } };

const CREATED = { bookingId: 'b1', paymentId: 'p-1', amount: 340000, orderName: '숲속동 3호', expiresAt: '2027-01-10T16:00:00Z', done: false };

beforeEach(() => {
  vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2027-01-10T15:30:00Z'));
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  calls = [];
  answer = () => null;
  vi.stubGlobal('fetch', vi.fn(async (input: string, init: { method?: string; body?: string; headers: Record<string, string> }) => {
    const url = new URL(input);
    const call: Call = { path: url.pathname.replace('/partner/widget/v1/', ''), method: init.method ?? 'GET', body: init.body ? JSON.parse(init.body) : null, headers: init.headers };
    calls.push(call);
    const early = answer(call);
    if (early) return early;
    const [root, id = '', last] = call.path.split('/');
    if (root === 'places') {
      if (!id) return json(200, { places });
      return json(200, last ? stayOf(id, url.searchParams.get('checkIn')!, url.searchParams.get('checkOut')!) : placeDetail(id));
    }
    if (id === 'quote') return json(200, quoteOf(call.body as never));
    if (!id) return json(200, CREATED);
    if (last === 'confirm') return json(200, { status: 'paid', price: 340000 });
    if (last === 'cancel') return json(200, { status: 'cancelled' });
    return json(200, { status: 'pending', price: 340000 });
  }));
  // 결제사로 떠나면 이 화면은 사라진다. 돌아오는 것은 comeBack 이 흉내 낸다
  requestPayment.mockReset().mockReturnValue(new Promise(() => {}));
  const toss = () => ({ widgets: () => ({ setAmount: async () => {}, renderPaymentMethods: async () => ({ destroy: async () => {} }), requestPayment }) });
  vi.stubGlobal('TossPayments', Object.assign(toss, { ANONYMOUS: 'ANONYMOUS' }));
  told = vi.spyOn(window.parent, 'postMessage').mockImplementation(() => {});
  window.name = 'camfit-places-0';
  tokens = 0;
  gives = true;
  const give = () => gives && turnstile.callback(`n${(tokens += 1)}`);
  vi.stubGlobal('turnstile', { render: (_: HTMLElement, options: typeof turnstile) => { turnstile = options; give(); return 'w1'; }, reset: give, remove: () => {} });
});
afterEach(() => {
  cleanup();
  sessionStorage.clear();
  saveToken('c1', null);
  history.replaceState(null, '', '/');
  window.name = '';
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const start = (session = 's') =>
  act(async () => {
    window.dispatchEvent(new MessageEvent('message', { source: window.parent, data: { source: 'camfit-sdk', kind: 'start', widget: 'places', clientId: 'c1', session, theme: {} } }));
    await new Promise((r) => setTimeout(r, 0));
  });
const openApp = async () => {
  render(<App />);
  await start();
  await settle();
};
const message = async (source: unknown, data: object, origin = location.origin) => {
  const event = new MessageEvent('message', { data, origin });
  Object.defineProperty(event, 'source', { value: source });
  window.dispatchEvent(event);
  await settle();
  await settle();
};
/** 별무리고개 글램핑의 숲속동 3호를 1월 15일부터 2박으로 고르고 다음을 누른다 */
const pickRoom = async () => {
  await click(screen.getByText('별무리고개 글램핑'));
  for (const date of ['2027-01-15', '2027-01-17']) await click(screen.getByRole('button', { name: new RegExp(`^${longDate(date)}`) }));
  await click(screen.getByRole('radio', { name: /숲속동 3호.*2박 총 340,000원/ }));
  await click(screen.getByText('다음'));
};
const goToPay = async () => {
  saveToken('c1', 't1');
  await openApp();
  await pickRoom();
  fireEvent.change(screen.getByLabelText('요청 사항'), { target: { value: '늦게 도착해요' } });
  await click(screen.getByRole('checkbox', { name: /동의해요/ }));
};
const payButton = () => screen.getByRole('button', { name: '340,000원 결제하기' });
/** 결제사에서 돌아와 iframe 이 새로 켜졌다 */
const comeBack = async (query: string, slot = 'camfit-places-0') => {
  cleanup();
  history.replaceState(null, '', `/widget.html?pay=${slot}${query}`);
  await openApp();
};
const SUCCESS = '&paymentType=NORMAL&orderId=p-1&paymentKey=key1&amount=340000';
const formKept = () => {
  expect(heading('예약자 정보와 결제')).toBe(true);
  expect(text()).toContain('숲속동 3호');
  expect(screen.getByLabelText<HTMLTextAreaElement>('요청 사항').value).toBe('늦게 도착해요');
};
const mobile = () => vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile');
const fakeTab = () => {
  const tab = { postMessage: vi.fn(), close: vi.fn() };
  const open = vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window);
  return { tab, open };
};

test('PC: 로그인부터 예약 완료까지 위젯 안에서 간다', async () => {
  const { tab: popup, open } = fakeTab();
  await openApp();
  await pickRoom();
  expect(String(open.mock.calls[0]![0])).toBe('https://web.example/partner-widget/login?client=c1');
  expect(text()).toContain('로그인하면 결제로 넘어가요');
  expect(of('checkout/quote')).toHaveLength(0);
  await message(popup, { source: 'camfit-login', token: 't1' }, 'https://web.example');

  expect(screen.getByRole('heading', { name: '예약자 정보와 결제' })).toBe(document.activeElement);
  expect(of('checkout/quote')[0]).toMatchObject({ method: 'POST', body: { campId: 'p1', zoneId: 'p1-1', checkIn: '2027-01-15', checkOut: '2027-01-17', adults: 2, teens: 0, children: 0 }, headers: { 'X-Camfit-Widget-Session': 's', 'X-Camfit-Widget-User': 't1' } });
  for (const part of ['1.15(금) 15:00', '1.17(일) 11:00', '성인 2명', '숙박료340,000원', '추가 요금0원', '합계340,000원', '이용 7일 전까지100% 환불', '입실과 퇴실']) expect(text()).toContain(part);
  expect(screen.getByLabelText<HTMLInputElement>(/^이름/).value).toBe('김예시');

  // 빠진 것이 있으면 예약을 만들지 않고 그 칸을 읽어 준다
  fireEvent.change(screen.getByLabelText(/^연락처/), { target: { value: '12' } });
  await click(payButton());
  expect(of('checkout')).toHaveLength(0);
  const contact = screen.getByLabelText(/^연락처/);
  expect(document.activeElement).toBe(contact);
  expect(document.getElementById(contact.getAttribute('aria-describedby')!)!.textContent).toBe('연락처를 숫자로 정확히 적어 주세요');
  expect(text()).toContain('운영 정책에 동의해 주세요');
  fireEvent.change(contact, { target: { value: '010-1234-5678' } });
  await click(screen.getByRole('checkbox', { name: /동의해요/ }));

  await click(payButton());
  expect(of('checkout')[0]!.body).toEqual({ campId: 'p1', zoneId: 'p1-1', checkIn: '2027-01-15', checkOut: '2027-01-17', adults: 2, teens: 0, children: 0, name: '김예시', contact: '01012345678', request: '', total: 340000, agreed: true, nonce: 'n1' });
  expect(of('checkout')[0]!.headers['Idempotency-Key']).toMatch(/^[\w-]{16,128}$/);
  const back = `${location.origin}${location.pathname}?pay=camfit-places-0`;
  expect(requestPayment.mock.calls).toEqual([[{ orderId: 'p-1', orderName: '숲속동 3호', customerName: '김예시', successUrl: back, failUrl: back, windowTarget: 'self' }]]);
  expect(told.mock.calls.at(-1)![0]).toEqual({ source: 'camfit-widget', kind: 'height', height: 720 });

  await comeBack(SUCCESS);
  expect(of('checkout/b1/confirm').map(({ body }) => body)).toEqual([{ paymentId: 'p-1', paymentKey: 'key1', amount: 340000 }]);
  expect(heading('예약 완료')).toBe(true);
  expect(text()).toContain('결제 금액340,000원');
  expect(screen.getByText('캠핏 예약 내역 보기').getAttribute('href')).toBe('https://web.example/reservation/result/b1');
  expect(location.search).toBe('');
  expect(Object.keys(sessionStorage)).toEqual(['camfit-user:c1']);
  // 파트너 페이지에는 높이와 상태만 간다
  expect(new Set(told.mock.calls.flatMap(([m]) => Object.keys(m as object)))).toEqual(new Set(['source', 'kind', 'height']));
});

test.each(['&orderId=p-1&paymentKey=key1&amount=1', '&orderId=other&paymentKey=key1&amount=340000'])('돌아온 값이 저장한 것과 다르면 승인하지 않고 예약을 놓는다 %s', async (query) => {
  await goToPay();
  await click(payButton());
  await comeBack(query);
  expect(of('checkout/b1/confirm')).toHaveLength(0);
  expect(of('checkout/b1/cancel').map(({ body }) => body)).toEqual([{ paymentId: 'p-1' }]);
  expect(text()).toContain('결제 정보가 달라 결제하지 않았어요');
  formKept();
});

test('결제를 그만두거나 거절되면 이유를 보이고 다시 결제할 수 있다', async () => {
  await goToPay();
  await click(payButton());
  await comeBack('&code=PAY_PROCESS_CANCELED&message=x');
  expect(of('checkout/b1/cancel')).toHaveLength(1);
  expect(screen.getByRole('alert').textContent).toContain('결제를 마치지 않았어요');
  formKept();

  await click(payButton());
  expect(of('checkout')).toHaveLength(2);
  expect(of('checkout')[1]!.headers['Idempotency-Key']).not.toBe(of('checkout')[0]!.headers['Idempotency-Key']);
  answer = ({ path }) => (path.endsWith('confirm') ? json(402, { code: 'PAYMENT_FAILED', message: '카드 한도를 넘었어요' }) : null);
  await comeBack(SUCCESS);
  expect(screen.getByRole('alert').textContent).toContain('카드 한도를 넘었어요');
  expect(of('checkout/b1/cancel')).toHaveLength(2);
  formKept();
});

test('다른 위젯이 하던 결제는 이어받지 않는다', async () => {
  await goToPay();
  await click(payButton());
  cleanup();
  window.name = 'camfit-places-1';
  await openApp();
  expect(heading('숙소 선택')).toBe(true);
  await comeBack(SUCCESS, 'camfit-places-1');
  expect(of('checkout/b1/confirm')).toHaveLength(0);
});

test('승인 응답을 못 받으면 실패로 보지 않고 상태를 묻는다. 모르면 다시 확인하게 한다', async () => {
  await goToPay();
  await click(payButton());
  answer = ({ path }) => {
    if (path.endsWith('confirm')) throw new TypeError('끊김');
    return null;
  };
  vi.useFakeTimers({ toFake: ['setTimeout'], shouldAdvanceTime: true, advanceTimeDelta: 20 });
  await comeBack(SUCCESS);
  await act(() => vi.advanceTimersByTimeAsync(10_000));
  expect(of('checkout/b1')).toHaveLength(3);
  expect(of('checkout/b1/cancel')).toHaveLength(0);
  expect(text()).toContain('이미 결제됐을 수 있으니 다시 확인해 주세요');
  answer = ({ path }) => (path === 'checkout/b1' ? json(200, { status: 'paid', price: 340000 }) : path.endsWith('confirm') ? json(500, {}) : null);
  await click(screen.getByText('다시 확인하기'));
  await settle();
  expect(heading('예약 완료')).toBe(true);
});

test.each([false, true])('승인 여부를 서버도 모르면 취소하거나 다시 승인하지 않고 상태만 묻는다 (결제 탭이 알림: %s)', async (fromTab) => {
  if (fromTab) mobile();
  const { tab } = fakeTab();
  await goToPay();
  await click(payButton());
  answer = ({ path }) => (path.endsWith('confirm') ? json(409, { code: 'CONFIRM_UNKNOWN', message: 'x' }) : null);
  vi.useFakeTimers({ toFake: ['setTimeout'], shouldAdvanceTime: true, advanceTimeDelta: 20 });
  if (fromTab) await message(tab, { source: 'camfit-pay', kind: 'news', paymentKey: 'key1', unknown: true });
  else await comeBack(SUCCESS);
  await act(() => vi.advanceTimersByTimeAsync(10_000));
  const confirms = fromTab ? 0 : 1;
  expect(screen.queryByRole('button', { name: /결제하기|그만두기|탭 다시 열기/ })).toBeNull();
  expect(screen.getByText('캠핏 예약 내역 보기')).toBeTruthy();
  // 페이지가 새로 켜져도 같다
  cleanup();
  history.replaceState(null, '', '/widget.html');
  await openApp();
  await act(() => vi.advanceTimersByTimeAsync(10_000));
  answer = ({ path }) => (path === 'checkout/b1' ? json(200, { status: 'paid', price: 340000 }) : null);
  await click(screen.getByText('다시 확인하기'));
  expect(heading('예약 완료')).toBe(true);
  expect([of('checkout/b1/confirm').length, of('checkout/b1/cancel').length]).toEqual([confirms, 0]);
});

test('402 를 받아도 이미 결제됐으면 완료로 간다', async () => {
  await goToPay();
  await click(payButton());
  answer = ({ path }) => (path.endsWith('confirm') ? json(402, { code: 'PAYMENT_FAILED', message: '거절' }) : path === 'checkout/b1' ? json(200, { status: 'paid', price: 340000 }) : null);
  await comeBack(SUCCESS);
  expect(heading('예약 완료')).toBe(true);
  expect(of('checkout/b1/cancel')).toHaveLength(0);
});

test('만들어졌는지 모르면 같은 내용은 같은 키로, 내용이 바뀌거나 DUPLICATE_REQUEST 면 새 키로 보낸다', async () => {
  await goToPay();
  answer = ({ path }) => {
    if (path === 'checkout') throw new TypeError('끊김');
    return null;
  };
  await click(payButton());
  expect(screen.getByRole('alert').textContent).toContain('잠시 후 다시 시도해 주세요');
  await click(payButton());
  fireEvent.change(screen.getByLabelText('요청 사항'), { target: { value: '일찍 도착해요' } });
  answer = ({ path }) => (path === 'checkout' ? json(409, { code: 'DUPLICATE_REQUEST', message: '이미 받은 요청이에요' }) : null);
  await click(payButton());
  // 처리 중일 수도 있어 저절로 다시 보내지 않는다
  expect(of('checkout')).toHaveLength(5);
  answer = () => null;
  await click(payButton());
  const keys = of('checkout').map(({ headers }) => headers['Idempotency-Key']);
  const [a, b, c] = [keys[0], keys[4], keys[5]];
  expect(keys).toEqual([a, a, a, a, b, c]);
  expect(new Set([a, b, c]).size).toBe(3);
  expect(requestPayment).toHaveBeenCalledTimes(1);
  // 토큰은 보낼 때마다 다르다
  expect(new Set(of('checkout').map(({ body }) => body!.nonce)).size).toBe(6);
});

test('보안 확인에 걸리면 새 토큰으로 한 번만 다시 보내고, 또 걸리면 안내와 결제 버튼을 남긴다', async () => {
  await goToPay();
  let left = 1;
  answer = ({ path }) => (path === 'checkout' && left-- > 0 ? json(403, { code: 'SECURITY_CHECK_FAILED', message: '보안 확인을 마치지 못했어요' }) : null);
  await click(payButton());
  expect(of('checkout').map(({ body }) => body!.nonce)).toEqual(['n1', 'n2']);
  expect(requestPayment).toHaveBeenCalledTimes(1);
  await comeBack('&code=USER_CANCEL');
  left = 9;
  await click(payButton());
  expect(of('checkout')).toHaveLength(4);
  expect(screen.getByRole('alert').textContent).toContain('보안 확인을 마치지 못했어요');
  expect(payButton()).toHaveProperty('disabled', false);
  // 다시 누를 때 기다리지 않게 새 토큰을 받아 둔다
  expect(tokens).toBe(Number(String(of('checkout')[3]!.body!.nonce).slice(1)) + 1);
});

test('응답을 놓친 뒤 DUPLICATE_REQUEST 를 받으면 다음에는 새 키로 보낸다', async () => {
  await goToPay();
  let sent = 0;
  answer = ({ path }) => {
    if (path !== 'checkout') return null;
    sent += 1;
    if (sent === 1) throw new TypeError('끊김');
    return sent === 2 ? json(409, { code: 'DUPLICATE_REQUEST', message: '이미 받은 요청이에요' }) : null;
  };
  await click(payButton());
  await click(payButton());
  const [first, second, third] = of('checkout').map(({ headers }) => headers['Idempotency-Key']);
  expect(second).toBe(first);
  expect(third).not.toBe(first);
});

test('앞 요청이 처리 중이면 다음에도 같은 키로 보낸다', async () => {
  await goToPay();
  let sent = 0;
  answer = ({ path }) => (path === 'checkout' && (sent += 1) === 1 ? json(409, { code: 'IN_PROGRESS', message: '앞 요청을 처리하고 있어요' }) : null);
  await click(payButton());
  expect(screen.getByRole('alert').textContent).toContain('앞 요청을 처리하고 있어요');
  await click(payButton());
  const [first, second] = of('checkout').map(({ headers }) => headers['Idempotency-Key']);
  expect(second).toBe(first);
  expect(requestPayment).toHaveBeenCalledTimes(1);
});

test('승인이 잠시 막히면 예약을 놓지 않고, 다시 확인하면 같은 결제를 승인한다', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout'], shouldAdvanceTime: true, advanceTimeDelta: 20 });
  await goToPay();
  await click(payButton());
  let blocked = true;
  answer = ({ path }) => (path.endsWith('confirm') && blocked ? json(503, { code: 'UNAVAILABLE', message: '잠시 뒤 다시 시도해 주세요' }) : path === 'checkout/b1' ? json(200, { status: 'pending', price: 340000 }) : null);
  await comeBack(SUCCESS);
  await act(() => vi.advanceTimersByTimeAsync(60_000));
  expect(of('checkout/b1/cancel')).toHaveLength(0);
  blocked = false;
  await click(screen.getByRole('button', { name: '다시 확인하기' }));
  expect(of('checkout/b1/confirm')).toHaveLength(2);
  expect(heading('예약 완료')).toBe(true);
});

test('사람 확인이 필요하면 마칠 때까지 결제 버튼을 막고 알린다', async () => {
  gives = false;
  await goToPay();
  expect(turnstile).toMatchObject({ sitekey: '1x00000000000000000000AA', appearance: 'interaction-only', size: 'compact' });
  act(() => turnstile['before-interactive-callback']());
  expect(text()).toContain('사람인지 확인하면');
  expect(payButton()).toHaveProperty('disabled', true);
  act(() => turnstile.callback('human'));
  expect(text()).not.toContain('사람인지 확인하면');
  await click(payButton());
  expect(of('checkout')[0]!.body!.nonce).toBe('human');
});

test.each(['blocked', 'late'])('Turnstile 스크립트가 막히거나 늦으면 토큰 없이 보낸다 (%s)', async (how) => {
  vi.stubGlobal('turnstile', undefined);
  await goToPay();
  const script = document.querySelector<HTMLScriptElement>('script[src*="challenges.cloudflare.com"]')!;
  if (how === 'blocked') {
    script.onerror!(new Event('error'));
    await settle();
    await click(payButton());
  } else {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'], shouldAdvanceTime: true, advanceTimeDelta: 1 });
    await click(payButton());
    expect(of('checkout')).toHaveLength(0);
    await act(() => vi.advanceTimersByTimeAsync(8100));
    script.onerror!(new Event('error'));
  }
  expect(of('checkout')).toHaveLength(1);
  expect(of('checkout')[0]!.body).not.toHaveProperty('nonce');
  expect(requestPayment).toHaveBeenCalledTimes(1);
});

test('결제사 인증까지 마친 예약을 찾지 못하면 실패로 보지 않는다', async () => {
  await goToPay();
  await click(payButton());
  answer = ({ path }) => (path.startsWith('checkout/b1') ? json(404, { code: 'BOOKING_NOT_FOUND', message: 'x' }) : null);
  await comeBack(SUCCESS);
  expect(text()).toContain('결제 결과를 아직 확인하지 못했어요');
  expect(screen.queryByRole('button', { name: /결제하기/ })).toBeNull();
});

test('randomUUID 와 AbortSignal.timeout 이 없는 브라우저에서도 예약한다', async () => {
  vi.stubGlobal('crypto', { getRandomValues: crypto.getRandomValues.bind(crypto) });
  vi.stubGlobal('AbortSignal', {});
  window.name = '';
  await goToPay();
  await click(payButton());
  expect(of('checkout')[0]!.headers['Idempotency-Key']).toMatch(/^[\da-f]{32}$/);
  expect(requestPayment).toHaveBeenCalledTimes(1);
});

test.each([
  [400, 'INVALID_REQUEST', '340,000원 결제하기'],
  [503, 'UNAVAILABLE', '340,000원 결제하기'],
  [400, 'INVALID_DATES', '다시 고르기'],
  [400, 'INVALID_PEOPLE', '다시 고르기'],
])('예약을 만들다 거절되면 서버가 준 이유를 보이고 다시 보내지 않는다 (%i %s)', async (status, code, button) => {
  await goToPay();
  answer = ({ path }) => (path === 'checkout' ? json(status, { code, message: '서버가 준 이유' }) : null);
  await click(payButton());
  expect(of('checkout')).toHaveLength(1);
  expect(screen.getByRole('alert').textContent).toContain('서버가 준 이유');
  expect(screen.getByRole('button', { name: button })).toBeTruthy();
});

test('마감되면 객실을 다시 고르게 하고, 빈자리를 새로 묻는다', async () => {
  await goToPay();
  answer = ({ path }) => (path === 'checkout' ? json(409, { code: 'SOLD_OUT', message: '방금 예약이 마감됐어요' }) : null);
  await click(payButton());
  expect(screen.getByRole('alert').textContent).toContain('방금 예약이 마감됐어요');
  const before = of('places/p1/stay').length;
  await click(screen.getByText('다시 고르기'));
  expect(heading('날짜와 객실 선택')).toBe(true);
  expect(of('places/p1/stay')).toHaveLength(before + 1);
  expect(screen.getByRole<HTMLInputElement>('radio', { name: /숲속동 3호/ }).checked).toBe(false);
});

test('금액이 바뀌면 새 금액을 보이고 다시 동의를 받는다', async () => {
  await goToPay();
  answer = ({ path, body }) => {
    if (path === 'checkout') return json(409, { code: 'PRICE_CHANGED', message: '금액이 바뀌었어요' });
    if (path === 'checkout/quote') return json(200, { ...quoteOf(body as never), price: { room: 340000, extra: 10000, total: 350000 } });
    return null;
  };
  await click(payButton());
  expect(screen.getByRole('alert').textContent).toContain('금액이 바뀌었어요');
  expect(screen.getByRole('button', { name: '350,000원 결제하기' })).toBeTruthy();
  expect(screen.getByRole<HTMLInputElement>('checkbox', { name: /동의해요/ }).checked).toBe(false);
  expect(screen.getByLabelText<HTMLTextAreaElement>('요청 사항').value).toBe('늦게 도착해요');
});

test.each([
  [403, 'IDENTITY_REQUIRED', '본인 인증을 마친 뒤', '다시 확인하기'],
  [409, 'NOT_SUPPORTED', '캠핏에서 예약해 주세요', '다시 고르기'],
  [404, 'NOT_LINKED', '다른 숙소나 객실을', '다시 고르기'],
])('결제할 수 없는 숙소는 이유와 다음에 할 일을 보인다 (%i %s)', async (status, code, hint, button) => {
  saveToken('c1', 't1');
  answer = ({ path }) => (path === 'checkout/quote' ? json(status, { code, message: '서버가 준 이유' }) : null);
  await openApp();
  await pickRoom();
  expect(screen.getByRole('alert').textContent).toContain('서버가 준 이유');
  expect(text()).toContain(hint);
  expect(screen.getByRole('button', { name: button })).toBeTruthy();
});

test('0원이면 결제 없이 끝난다', async () => {
  answer = ({ path, body }) => {
    if (path === 'checkout/quote') return json(200, { ...quoteOf(body as never), price: { room: 0, extra: 0, total: 0 } });
    if (path === 'checkout') return json(200, { ...CREATED, paymentId: null, expiresAt: null, amount: 0, done: true });
    return null;
  };
  await goToPay();
  await click(screen.getByRole('button', { name: '예약하기' }));
  expect(heading('예약 완료')).toBe(true);
  expect(requestPayment).not.toHaveBeenCalled();
});

test('로그인이 풀렸으면 다시 로그인해 이어 간다', async () => {
  await goToPay();
  answer = ({ path, headers }) => (path === 'checkout' && headers['X-Camfit-Widget-User'] === 't1' ? json(401, { code: 'WIDGET_LOGIN_REQUIRED' }) : null);
  await click(payButton());
  const { tab: popup } = fakeTab();
  await click(screen.getByText('캠핏 로그인'));
  await message(popup, { source: 'camfit-login', token: 't2' }, 'https://web.example');
  formKept();
  await click(payButton());
  expect(requestPayment).toHaveBeenCalledTimes(1);
});

test('모바일: 새 탭을 바로 열고, 탭의 말이 아니라 서버의 답으로 완료를 안다', async () => {
  mobile();
  const { tab, open } = fakeTab();
  await goToPay();
  expect(text()).toContain('새 탭에서 결제 수단을 고르고');
  // 누르는 처리 안에서, 예약을 만들기 전에 열려야 막히지 않는다
  let madeBefore = -1;
  open.mockImplementation(() => {
    madeBefore = of('checkout').length;
    return tab as unknown as Window;
  });
  fireEvent.click(payButton());
  expect([open.mock.calls.length, madeBefore]).toEqual([1, 0]);
  expect(String(open.mock.calls[0]![0])).toBe(`${location.origin}/pay.html`);
  await settle();
  await settle();
  expect(heading('새 탭에서 결제')).toBe(true);

  const hello = { source: 'camfit-pay', kind: 'hello' };
  await message(tab, hello, 'https://evil.example');
  await message(window, hello);
  expect(tab.postMessage).not.toHaveBeenCalled();
  await message(tab, hello);
  // 갖고 있던 세션을 주지 않고 새로 받아서 준다
  expect(tab.postMessage).not.toHaveBeenCalled();
  expect(told.mock.calls.at(-1)![0]).toEqual({ source: 'camfit-widget', kind: 'session-expired' });
  await start('s2');
  const [ticket, target] = tab.postMessage.mock.calls[0]!;
  expect(target).toBe(location.origin);
  expect(ticket).toMatchObject({ session: 's2', token: 't1', order: { bookingId: 'b1', paymentId: 'p-1', amount: 340000, variantKey: 'DEFAULT' } });

  await message(tab, { source: 'camfit-pay', kind: 'news' });
  expect(heading('예약 완료')).toBe(false);
  answer = ({ path }) => (path === 'checkout/b1' ? json(200, { status: 'paid', price: 340000 }) : null);
  act(() => { document.dispatchEvent(new Event('visibilitychange')); });
  await settle();
  expect(heading('예약 완료')).toBe(true);
  const done = [{ source: 'camfit-pay-paid', paymentId: 'p-1' }, location.origin];
  expect(tab.postMessage).toHaveBeenLastCalledWith(...done);
  // 늦게 돌아온 결제 탭이 물어도 답한다
  tab.postMessage.mockClear();
  await message(tab, { source: 'camfit-pay', kind: 'news', paymentId: 'p-1', paymentKey: 'key1' });
  expect(tab.postMessage).toHaveBeenLastCalledWith(...done);
});

test('모바일: 위젯이 새로 켜져도 결제 탭의 소식을 듣고 한 번만 승인한 뒤 알려 준다', async () => {
  mobile();
  const { tab } = fakeTab();
  await goToPay();
  await click(payButton());
  cleanup();
  await openApp();
  const news = { source: 'camfit-pay', kind: 'news', paymentId: 'p-1', paymentKey: 'key1' };
  await message(tab, { ...news, paymentId: 'other' });
  expect(of('checkout/b1/confirm')).toHaveLength(0);
  let resolve = (_: Response) => {};
  vi.mocked(fetch).mockImplementationOnce(() => new Promise((ok) => { resolve = ok; }));
  await message(tab, news);
  await message(tab, news);
  expect(heading('결제 확인')).toBe(true);
  await act(async () => { resolve(json(200, { price: 340000 })); });
  await settle();
  expect(heading('예약 완료')).toBe(true);
  expect(of('checkout/b1/confirm')).toHaveLength(0);
  expect(tab.postMessage).toHaveBeenLastCalledWith({ source: 'camfit-pay-paid', paymentId: 'p-1' }, location.origin);
});

test('모바일: 새 세션을 못 받으면 기다리다 가진 것을 준다', async () => {
  mobile();
  const { tab } = fakeTab();
  await goToPay();
  await click(payButton());
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'], shouldAdvanceTime: true, advanceTimeDelta: 1 });
  await message(tab, { source: 'camfit-pay', kind: 'hello' });
  await act(() => vi.advanceTimersByTimeAsync(10_100));
  expect(tab.postMessage.mock.calls.at(-1)![0]).toMatchObject({ source: 'camfit-pay-ticket', session: 's' });
});

test('모바일: 결과를 묻는 간격을 늘리고, 돌아오면 바로 묻고, 너무 잦다고 하면 더 쉰다', async () => {
  mobile();
  fakeTab();
  await goToPay();
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'], shouldAdvanceTime: true, advanceTimeDelta: 1 });
  await click(payButton());
  const asked = () => of('checkout/b1').length;
  const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
  expect(asked()).toBe(1);
  await pass(60_000);
  // 3초마다면 21번이다
  expect([asked() >= 5, asked() <= 8]).toEqual([true, true]);
  const before = asked();
  answer = ({ path }) => (path === 'checkout/b1' ? json(429, { code: 'RATE_LIMITED', message: 'x' }) : null);
  act(() => { document.dispatchEvent(new Event('visibilitychange')); });
  await pass(10);
  expect(asked()).toBe(before + 1);
  await pass(12_000);
  expect(asked()).toBe(before + 1);
  await pass(4000);
  expect(asked()).toBe(before + 2);
  expect(heading('새 탭에서 결제')).toBe(true);
});

test('모바일: 페이지가 새로 켜져도 이어 확인하고, 그만두면 예약을 놓는다', async () => {
  mobile();
  const { open } = fakeTab();
  await goToPay();
  await click(payButton());
  cleanup();
  await openApp();
  expect(heading('새 탭에서 결제')).toBe(true);
  await click(screen.getByText('결제 탭 다시 열기'));
  expect(open).toHaveBeenCalledTimes(2);
  await click(screen.getByText('결제 그만두기'));
  expect(of('checkout/b1/cancel')).toHaveLength(1);
  formKept();
});

test('모바일: 그만두었는지 모르면 다시 결제하게 두지 않는다', async () => {
  mobile();
  fakeTab();
  await goToPay();
  await click(payButton());
  answer = ({ path }) => {
    if (path.endsWith('cancel')) throw new TypeError('끊김');
    return null;
  };
  await click(screen.getByText('결제 그만두기'));
  expect(text()).toContain('결제 결과를 아직 확인하지 못했어요');
});

test('모바일: 탭이 막히면 예약을 만들지 않고, 예약에 실패하면 탭을 닫는다', async () => {
  mobile();
  const { tab, open } = fakeTab();
  open.mockReturnValueOnce(null);
  await goToPay();
  await click(payButton());
  expect(screen.getByRole('alert').textContent).toContain('팝업을 허용하고');
  expect(of('checkout')).toHaveLength(0);
  answer = ({ path }) => (path === 'checkout' ? json(429, { code: 'RATE_LIMITED', message: '요청이 많아요' }) : null);
  await click(payButton());
  expect(tab.close).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('alert').textContent).toContain('요청이 많아요');
});

const TICKET = { source: 'camfit-pay-ticket', session: 's', token: 't1', vars: {}, order: { ...CREATED, variantKey: 'DEFAULT', customerName: '김예시' } };
const openPay = async (query: string) => {
  history.replaceState(null, '', `/pay.html${query}`);
  render(<Pay />);
  await settle();
  await settle();
};
const openedBy = () => {
  const opener = { postMessage: vi.fn() };
  vi.stubGlobal('opener', opener);
  return opener;
};

test('결제 탭: 위젯에게 값을 받아 결제로 가고, 돌아오면 승인한다', async () => {
  const opener = openedBy();
  history.replaceState(null, '', '/pay.html');
  render(<Pay />);
  await settle();
  expect(opener.postMessage.mock.calls[0]).toEqual([{ source: 'camfit-pay', kind: 'hello' }, location.origin]);
  await message(opener, TICKET);
  await act(async () => { await new Promise((r) => setTimeout(r, 600)); });
  await click(payButton());
  expect(requestPayment.mock.calls[0]![0]).toMatchObject({ orderId: 'p-1', successUrl: `${location.origin}/pay.html?pay=tab`, windowTarget: 'self' });
  cleanup();
  await openPay(`?pay=tab${SUCCESS}`);
  expect(of('checkout/b1/confirm')[0]!.body).toEqual({ paymentId: 'p-1', paymentKey: 'key1', amount: 340000 });
  expect(text()).toContain('결제를 마쳤어요');
  expect([location.search, sessionStorage.length]).toEqual(['', 0]);
});

test('결제 탭: 그만두면 다시 고를 수 있고, 금액이 다르면 승인하지 않는다', async () => {
  vi.stubGlobal('opener', null);
  sessionStorage.setItem('camfit-pay-ticket', JSON.stringify(TICKET));
  await openPay('?pay=tab&code=PAY_PROCESS_CANCELED');
  expect(screen.getByRole('alert').textContent).toContain('결제를 마치지 않았어요');
  expect(payButton()).toBeTruthy();
  cleanup();
  await openPay('?pay=tab&orderId=p-1&paymentKey=key1&amount=1');
  expect([of('checkout/b1/confirm').length, of('checkout/b1/cancel').length]).toEqual([0, 1]);
  expect(text()).toContain('결제 정보가 달라 결제하지 않았어요');
});

test('결제 탭: 승인 여부를 모르면 상태만 묻고 위젯에도 알린다', async () => {
  const opener = openedBy();
  sessionStorage.setItem('camfit-pay-ticket', JSON.stringify(TICKET));
  answer = ({ path }) => (path.endsWith('confirm') ? json(409, { code: 'CONFIRM_UNKNOWN', message: 'x' }) : null);
  await openPay(`?pay=tab${SUCCESS}`);
  expect(opener.postMessage).toHaveBeenLastCalledWith({ source: 'camfit-pay', kind: 'news', paymentId: 'p-1', paymentKey: 'key1', unknown: true }, location.origin);
  await click(screen.getByText('다시 확인하기'));
  expect([of('checkout/b1/confirm').length, of('checkout/b1/cancel').length, of('checkout/b1').length]).toEqual([1, 0, 2]);
  expect(screen.queryByText(/결제하기/)).toBeNull();
});

const news = [{ source: 'camfit-pay', kind: 'news', paymentId: 'p-1', paymentKey: 'key1' }, location.origin];
const expired = ({ headers }: Call) => (headers['X-Camfit-Widget-Session'] === 's' ? json(401, { code: 'WIDGET_SESSION_INVALID' }) : null);
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const fakeTime = () => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'], shouldAdvanceTime: true, advanceTimeDelta: 1 });

test('결제 탭: 세션이 끝났으면 위젯에게 새로 받아 승인을 마친다', async () => {
  const opener = openedBy();
  sessionStorage.setItem('camfit-pay-ticket', JSON.stringify(TICKET));
  answer = expired;
  await openPay(`?pay=tab${SUCCESS}`);
  expect(opener.postMessage).toHaveBeenLastCalledWith({ source: 'camfit-pay', kind: 'hello', session: 's' }, location.origin);
  await message(opener, { ...TICKET, session: 's2' });
  expect(of('checkout/b1/confirm').map(({ headers }) => headers['X-Camfit-Widget-Session'])).toEqual(['s', 's2']);
  expect(of('checkout/b1/confirm')[1]!.body).toMatchObject({ paymentKey: 'key1' });
  expect(text()).toContain('결제를 마쳤어요');
});

test('결제 탭: 새 세션을 못 받으면 위젯이 잇게 거듭 알리고, 다시 확인할 때도 새로 청하고, 위젯이 마치면 완료로 간다', async () => {
  const opener = openedBy();
  sessionStorage.setItem('camfit-pay-ticket', JSON.stringify(TICKET));
  answer = expired;
  fakeTime();
  await openPay(`?pay=tab${SUCCESS}`);
  await pass(30_000);
  expect(text()).toContain('다시 결제하지 말고');
  expect(opener.postMessage).toHaveBeenLastCalledWith(...news);
  opener.postMessage.mockClear();
  await pass(15_000);
  expect(opener.postMessage).toHaveBeenLastCalledWith(...news);
  await click(screen.getByText('다시 확인하기'));
  expect(opener.postMessage).toHaveBeenLastCalledWith({ source: 'camfit-pay', kind: 'hello', session: 's' }, location.origin);
  await message(opener, { source: 'camfit-pay-paid', paymentId: 'other' });
  expect(text()).not.toContain('결제를 마쳤어요');
  await message(opener, { source: 'camfit-pay-paid', paymentId: 'p-1' });
  expect(text()).toContain('결제를 마쳤어요');
  // 늦은 실패가 완료 화면을 되돌리지 않는다
  await pass(30_000);
  expect(text()).toContain('결제를 마쳤어요');
  expect(sessionStorage.length).toBe(0);
});

test('결제 탭: 받은 값이 없으면 돌아가라고 안내한다', async () => {
  vi.stubGlobal('opener', null);
  await openPay(`?pay=tab${SUCCESS}`);
  expect(text()).toContain('결제 정보를 받지 못했어요');
});

test('결제 탭: 예약을 만드는 동안 오래 기다리고, 전에 받은 결제로 넘어가지 않는다', async () => {
  const opener = openedBy();
  sessionStorage.setItem('camfit-pay-ticket', JSON.stringify({ ...TICKET, order: { ...TICKET.order, paymentId: 'old', bookingId: 'old' } }));
  fakeTime();
  await openPay('');
  await message(opener, { source: 'camfit-pay-wait' });
  await pass(120_000);
  expect(text()).toContain('결제를 준비하고 있어요');
  await message(opener, TICKET);
  expect(payButton()).toBeTruthy();
  expect(of('checkout/old')).toHaveLength(0);
});

test('결제 탭: 결제사 화면에서 뒤로 오면 버튼을 풀고 상태를 다시 묻는다', async () => {
  vi.stubGlobal('opener', null);
  sessionStorage.setItem('camfit-pay-ticket', JSON.stringify(TICKET));
  await openPay('');
  await click(payButton());
  expect(screen.getByRole('button', { name: '진행 중' })).toBeTruthy();
  const show = async () => {
    act(() => { window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true })); });
    await settle();
    await settle();
  };
  await show();
  expect(payButton()).toHaveProperty('disabled', false);
  await click(payButton());
  answer = ({ path }) => (path === 'checkout/b1' ? json(200, { status: 'paid', price: 340000 }) : null);
  await show();
  expect(text()).toContain('결제를 마쳤어요');
});
