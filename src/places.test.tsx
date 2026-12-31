import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { PlaceBooking, StayRejected, type Checkout, type PlaceSource } from './components';
import { addDays, koreanToday, longDate } from './components/format';
import { placeDetail, places, stayOf } from './guide/samples';
import { App } from './widget/App';
import { saveToken } from './widget/login';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const click = async (element: HTMLElement) => {
  fireEvent.click(element);
  await settle();
};
const day = (date: string) => screen.getByRole<HTMLButtonElement>('button', { name: new RegExp(`^${longDate(date)}`) });
const pickDates = async (checkIn: string, checkOut: string) => {
  await click(day(checkIn));
  await click(day(checkOut));
};
const later = <T,>() => {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((ok, no) => { resolve = ok; reject = no; });
  return { promise, resolve, reject };
};

/** 예시 값으로 답하는 캠핏 API. answer 가 먼저 답하면 그것을 쓴다 */
let fetchMock: ReturnType<typeof vi.fn>;
let answer: (path: string, session: string) => Response | null;
const paths = () => fetchMock.mock.calls.map(([url]) => String(url).replace('https://api.example/partner/widget/v1/', ''));

beforeEach(() => {
  // 한국은 2027-01-11 이 막 됐고 UTC 는 아직 1월 10일이다
  vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2027-01-10T15:30:00Z'));
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  answer = () => null;
  fetchMock = vi.fn(async (input: string, init: { headers: Record<string, string> }) => {
    const url = new URL(input);
    const path = url.pathname.replace('/partner/widget/v1/', '');
    const early = answer(path, init.headers['X-Camfit-Widget-Session']!);
    if (early) return early;
    const [, id = '', stay] = path.split('/');
    if (!id) return json(200, { places });
    return json(200, stay ? stayOf(id, url.searchParams.get('checkIn')!, url.searchParams.get('checkOut')!) : placeDetail(id));
  });
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  cleanup();
  sessionStorage.clear();
  saveToken('c1', null);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const fromSdk = (data: object) =>
  act(async () => {
    window.dispatchEvent(new MessageEvent('message', { source: window.parent, data: { source: 'camfit-sdk', ...data } }));
    await new Promise((r) => setTimeout(r, 0));
  });
const start = (session = 's') => fromSdk({ kind: 'start', widget: 'places', clientId: 'c1', session, theme: {} });
const openApp = async () => {
  const told = vi.spyOn(window.parent, 'postMessage').mockImplementation(() => {});
  render(<App />);
  await start();
  return () => told.mock.calls.filter(([m]) => (m as { kind: string }).kind === 'session-expired').length;
};
const showFlow = async (over: Partial<PlaceSource> = {}, count = 1) => {
  const source: PlaceSource = {
    places: async () => places.slice(0, count),
    place: async (id) => placeDetail(id)!,
    stay: async (id, checkIn, checkOut) => stayOf(id, checkIn, checkOut)!,
    ...over,
  };
  render(<PlaceBooking source={source} checkout={{ resume: () => null } as unknown as Checkout} />);
  await settle();
};

test('숙소, 날짜, 인원을 고르면 그 값으로 요금을 묻는다', async () => {
  await openApp();
  await click(screen.getByText('별무리고개 글램핑'));
  expect(screen.getByText('140,000원부터', { selector: '.cf-room *' })).toBeTruthy();
  expect(screen.queryByRole('radio')).toBeNull();
  await pickDates('2027-01-15', '2027-01-17');
  expect(paths()).toEqual(['places', 'places/p1', 'places/p1/stay?checkIn=2027-01-15&checkOut=2027-01-17&adults=2&teens=0&children=0']);
  expect(fetchMock.mock.calls.every(([, init]) => JSON.stringify({ ...init, signal: null }) === '{"signal":null,"headers":{"X-Camfit-Widget-Session":"s"}}')).toBe(true);
  expect(screen.getByText('총액은 고른 인원의 요금이에요')).toBeTruthy();
  expect(screen.getByRole<HTMLInputElement>('radio', { name: /별빛동 1호.*예약 불가/ }).disabled).toBe(true);
  expect(screen.getByRole<HTMLButtonElement>('button', { name: '다음' }).disabled).toBe(true);
  await click(screen.getByRole('button', { name: '청소년 늘리기' }));
  expect(paths().at(-1)).toBe('places/p1/stay?checkIn=2027-01-15&checkOut=2027-01-17&adults=2&teens=1&children=0');
  await click(screen.getByRole('button', { name: '성인 줄이기' }));
  expect(screen.getByRole<HTMLButtonElement>('button', { name: '성인 줄이기' }).disabled).toBe(true);
});

test('숙소가 한 곳이면 목록을 건너뛰고 초점을 뺏지 않는다. 여러 곳이면 목록으로 돌아갈 수 있다', async () => {
  await showFlow();
  expect(screen.getByRole('heading', { name: '날짜와 객실 선택' })).toBeTruthy();
  expect(screen.queryByText('‹ 숙소 목록')).toBeNull();
  expect(document.activeElement).toBe(document.body);
  cleanup();
  await showFlow({}, 3);
  await click(screen.getByText('여울목언덕 스테이'));
  await click(screen.getByText('‹ 숙소 목록'));
  expect(within(screen.getByRole('list', { name: '숙소' })).getAllByRole('button')).toHaveLength(3);
});

test('달력은 한국 날짜로 오늘부터 고를 수 있고 방향키로 움직인다', async () => {
  await showFlow();
  expect(koreanToday()).toBe('2027-01-11');
  expect([day('2027-01-10').disabled, day('2027-01-11').disabled]).toEqual([true, false]);
  expect(screen.getByRole<HTMLButtonElement>('button', { name: '이전 달' }).disabled).toBe(true);
  day('2027-01-11').focus();
  const press = (key: string) => fireEvent.keyDown(document.activeElement!, { key });
  press('ArrowLeft');
  expect(document.activeElement).toBe(day('2027-01-11'));
  press('ArrowDown');
  press('ArrowRight');
  expect(document.activeElement).toBe(day('2027-01-19'));
  press('PageDown');
  expect(document.activeElement).toBe(day('2027-02-01'));
  press('ArrowLeft');
  expect(document.activeElement).toBe(day('2027-01-31'));
  // 퇴실일 자리에 입실일보다 앞선 날을 누르면 입실일부터 다시 고른다
  await pickDates('2027-01-20', '2027-01-15');
  expect(screen.getByText('1.15(금) 입실. 퇴실일을 골라 주세요')).toBeTruthy();
  expect([addDays('2027-02-28', 1), addDays('2028-02-28', 1), addDays('2027-01-01', -1)]).toEqual(['2027-03-01', '2028-02-29', '2026-12-31']);
});

test('날짜를 바꾸면 이전 가격과 고른 객실이 바로 사라지고, 늦게 온 이전 응답은 버린다', async () => {
  const first = later<ReturnType<typeof stayOf>>();
  const second = later<ReturnType<typeof stayOf>>();
  const stay = vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
  stay.mockImplementation(async (id: string, checkIn: string, checkOut: string) => stayOf(id, checkIn, checkOut));
  await showFlow({ stay });
  await pickDates('2027-01-12', '2027-01-13');
  expect(screen.getAllByText('요금 확인 중')).toHaveLength(3);
  await click(screen.getByText('날짜 바꾸기'));
  await pickDates('2027-01-12', '2027-01-15');
  second.resolve(stayOf('p1', '2027-01-12', '2027-01-15'));
  await settle();
  first.resolve(stayOf('p1', '2027-01-12', '2027-01-13'));
  await settle();
  expect(screen.getByText('3박 총 420,000원')).toBeTruthy();
  expect(screen.queryByText(/1박 총/)).toBeNull();

  await click(screen.getByRole('radio', { name: /숲속동/ }));
  await click(screen.getByText('날짜 바꾸기'));
  fireEvent.click(day('2027-01-20'));
  expect(document.body.textContent).not.toMatch(/박 총/);
  fireEvent.click(day('2027-01-21'));
  expect(document.body.textContent).not.toMatch(/박 총/);
  await settle();
  expect(screen.getByRole<HTMLInputElement>('radio', { name: /숲속동 3호.*1박 총 140,000원/ }).checked).toBe(false);
});

test('목록, 숙소, 요금 어디서 실패해도 다시 시도할 수 있고 고른 날짜는 남는다', async () => {
  const failOnce = <A extends unknown[], T>(read: (...args: A) => T) => vi.fn(async (...args: A) => read(...args)).mockRejectedValueOnce(new Error('실패'));
  const source = {
    places: failOnce(() => places.slice(0, 1)),
    place: failOnce((id: string) => placeDetail(id)!),
    stay: failOnce((id: string, checkIn: string, checkOut: string) => stayOf(id, checkIn, checkOut)!),
  };
  await showFlow(source);
  await click(screen.getByText('다시 시도'));
  expect(source.place).toHaveBeenCalledTimes(1);
  await click(screen.getByText('다시 시도'));
  await pickDates('2027-01-12', '2027-01-13');
  expect(screen.getByText('객실 요금을 불러오지 못했어요')).toBeTruthy();
  expect(document.body.textContent).not.toMatch(/박 총/);
  await click(screen.getByText('다시 시도'));
  expect(source.stay.mock.calls).toEqual(Array(2).fill(['p1', '2027-01-12', '2027-01-13', { adults: 2, teens: 0, children: 0 }]));
  expect(screen.getByText('1박 총 140,000원')).toBeTruthy();
});

test('숙소가 없거나, 모두 찼거나, 서버가 날짜를 거절하면 알맞게 안내한다', async () => {
  await showFlow({}, 0);
  expect(screen.getByText('예약할 수 있는 숙소가 없어요')).toBeTruthy();
  cleanup();
  await showFlow({ stay: async (_, checkIn, checkOut) => ({ checkIn, checkOut, nights: 1, rooms: [{ id: 'p1-1', available: true, totalPrice: null }] }) });
  await pickDates('2027-01-12', '2027-01-13');
  expect(screen.getByText(/예약할 수 있는 객실이 없어요/)).toBeTruthy();
  expect(screen.queryByText('다음')).toBeNull();
  cleanup();
  await showFlow({ stay: async () => { throw new StayRejected(); } });
  await pickDates('2027-01-12', '2027-01-13');
  expect(screen.getByText(/이 날짜로는 조회할 수 없어요/)).toBeTruthy();
  expect(screen.queryByText('다시 시도')).toBeNull();
});

test('고르는 사이 세션이 끝나면 새로 받아 이어 가고, 못 받아도 고른 것은 남는다', async () => {
  const asked = await openApp();
  await click(screen.getByText('별무리고개 글램핑'));
  answer = (_, session) => (session === 's2' ? null : json(401, { code: 'WIDGET_SESSION_INVALID' }));
  await pickDates('2027-01-12', '2027-01-13');
  expect(asked()).toBe(1);
  await fromSdk({ kind: 'failed' });
  expect(screen.getByText('객실 요금을 불러오지 못했어요')).toBeTruthy();
  await click(screen.getByText('다시 시도'));
  expect(asked()).toBe(2);
  await start('s2');
  expect(screen.getByText('1박 총 140,000원')).toBeTruthy();
  expect(paths().filter((path) => path === 'places')).toHaveLength(1);
});

test('서버의 400 은 날짜를 바꾸라는 안내가 된다', async () => {
  await openApp();
  await click(screen.getByText('별무리고개 글램핑'));
  answer = () => json(400, { code: 'BAD_REQUEST' });
  await pickDates('2027-01-12', '2027-01-13');
  expect(screen.getByText(/이 날짜로는 조회할 수 없어요/)).toBeTruthy();
});
