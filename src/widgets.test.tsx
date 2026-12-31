import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { BannerCarousel, BookingList, CouponList } from './components';
import { daysUntil } from './components/format';
import { init } from './sdk';
import { textOn, themeVars } from './theme';
import { App } from './widget/App';
import { saveToken } from './widget/login';
import type { Booking, Coupon } from './components';

const bookings: Booking[] = [
  { id: 'r1', placeName: '예시 펜션', roomName: '바다동 201호', imageUrl: 'https://img.example/1.jpg', checkIn: '2027-01-15', checkOut: '2027-01-17', price: 320000, status: 'upcoming', link: 'https://camfit.co.kr' },
];
const coupons: Coupon[] = [
  { id: 'c1', name: '첫 예약 쿠폰', discount: { kind: 'price', value: 10000 }, minPrice: 100000, expiresOn: '2027-01-31' },
  { id: 'c2', name: '평일 숙박 쿠폰', discount: { kind: 'percent', value: 10, max: 30000 }, minPrice: 0, expiresOn: '2027-02-28' },
];

const ORIGIN = 'https://widget.example';
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
});
afterEach(() => {
  cleanup();
  document.body.innerHTML = '';
  sessionStorage.clear();
  saveToken('c1', null);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test('파트너가 준 모양은 맞는 값만 쓴다', () => {
  expect(themeVars({ accent: 'red;}body{display:none', radius: 99, font: 'x;}' })).toEqual({});
  expect(themeVars({ accent: '#2b3a55', radius: 0 })).toEqual({ '--cf-accent': '#2b3a55', '--cf-on-accent': '#ffffff', '--cf-radius': '0px' });
  expect(themeVars({ dark: true, accent: '#2b3a55' })).toMatchObject({ '--cf-text': '#f5f6f8', '--cf-accent': '#2b3a55', '--cf-on-accent': '#ffffff' });
  expect(themeVars({ dark: 'yes' as unknown as boolean })).toEqual({});
  expect(textOn('#01df82')).toBe('#000000');
});

const mountSdk = () => {
  document.body.innerHTML = '<div id="a"></div>';
  const unmount = init({ key: 'pk_x', widgetOrigin: ORIGIN, apiBase: 'https://api.example' }).mount('#a', 'exhibitions');
  const frame = document.querySelector('iframe')!;
  const post = vi.spyOn(frame.contentWindow!, 'postMessage').mockImplementation(() => {});
  const say = (kind: string, over: object = {}, extra: object = {}) =>
    window.dispatchEvent(new MessageEvent('message', { data: { source: 'camfit-widget', kind, ...extra }, origin: ORIGIN, source: frame.contentWindow, ...over }));
  return { frame, post, say, unmount };
};

test('SDK 는 세션을 받아 캠핏 주소로만 넘기고, 공개 키는 넘기지 않는다', async () => {
  fetchMock.mockResolvedValue(json(200, { clientId: 'c1', session: 's1' }));
  const { post, say } = mountSdk();
  say('ready');
  await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
  expect(post.mock.calls[0]).toEqual([{ source: 'camfit-sdk', kind: 'start', widget: 'exhibitions', clientId: 'c1', session: 's1', theme: {} }, ORIGIN]);
});

test('SDK 는 다른 주소나 다른 창의 말을 듣지 않는다', async () => {
  const { frame, say } = mountSdk();
  say('ready', { origin: 'https://evil.example' });
  say('ready', { source: window });
  say('height', { origin: 'https://evil.example' }, { height: 500 });
  await flush();
  expect(fetchMock).not.toHaveBeenCalled();
  expect(frame.style.height).toBe('0px');
  say('height', {}, { height: 99999 });
  expect(frame.style.height).toBe('4000px');
});

test('걷어 내면 iframe 도 듣기도 없어진다', () => {
  const { say, unmount } = mountSdk();
  unmount();
  say('ready');
  expect([document.querySelector('iframe'), fetchMock.mock.calls.length]).toEqual([null, 0]);
});

test('같은 위젯을 여러 개 넣어도 iframe 이름이 서로 다르다', () => {
  document.body.innerHTML = '<div id="a"></div><div id="b"></div>';
  const camfit = init({ key: 'pk_x', widgetOrigin: ORIGIN, apiBase: 'https://api.example' });
  const unmount = camfit.mount('#a', 'places');
  camfit.mount('#b', 'places');
  expect([...document.querySelectorAll('iframe')].map(({ name }) => name)).toEqual(['camfit-places-0', 'camfit-places-1']);
  unmount();
  camfit.mount('#a', 'places');
  expect([...document.querySelectorAll('iframe')].map(({ name }) => name)).toEqual(['camfit-places-0', 'camfit-places-1']);
});

const start = (session: string, widget = 'exhibitions') =>
  act(async () => {
    window.dispatchEvent(new MessageEvent('message', { source: window.parent, data: { source: 'camfit-sdk', kind: 'start', widget, clientId: 'c1', session, apiBase: 'https://evil.example', theme: {} } }));
    await new Promise((r) => setTimeout(r, 0));
  });

test('세션이 끝나면 새 세션을 한 번만 청하고, 또 거절되면 안내를 보인다', async () => {
  const told = vi.spyOn(window.parent, 'postMessage').mockImplementation(() => {});
  fetchMock.mockImplementation(async () => json(401, {}));
  render(<App />);
  await start('old');
  const asked = () => told.mock.calls.filter(([m]) => (m as { kind: string }).kind === 'session-expired').length;
  expect(asked()).toBe(1);
  await start('new');
  expect(asked()).toBe(1);
  expect(screen.getByText('불러오지 못했어요')).toBeTruthy();
  fireEvent.click(screen.getByText('다시 시도'));
  expect(asked()).toBe(2);
});

test('받은 기획전을 그리고 새 창으로 연다', async () => {
  vi.spyOn(window.parent, 'postMessage').mockImplementation(() => {});
  fetchMock.mockResolvedValue(json(200, { exhibitions: [{ code: 'A', title: '겨울', brief: null, imageUrl: null, link: 'https://camfit.co.kr/x' }] }));
  render(<App />);
  await start('s');
  const link = screen.getByText('겨울').closest('a')!;
  expect([link.getAttribute('href'), link.target, link.rel]).toEqual(['https://camfit.co.kr/x', '_blank', 'noopener noreferrer']);
  expect(fetchMock.mock.calls[0]).toEqual(['https://api.example/partner/widget/v1/exhibitions', { signal: expect.any(Object), headers: { 'X-Camfit-Widget-Session': 's' } }]);
});

test('결제를 준비할 수 없는 브라우저에서도 다른 위젯은 나온다', async () => {
  vi.spyOn(window.parent, 'postMessage').mockImplementation(() => {});
  vi.stubGlobal('crypto', {});
  fetchMock.mockImplementation(async () => json(200, { exhibitions: [{ code: 'A', title: '겨울', brief: null, imageUrl: null, link: 'https://camfit.co.kr/x' }] }));
  render(<App />);
  await start('s', 'places');
  expect(screen.getByText('불러오지 못했어요')).toBeTruthy();
  await start('s');
  expect(screen.getByText('겨울')).toBeTruthy();
});

test('배너가 없으면 자리를 차지하지 않는다', () => {
  expect(render(<BannerCarousel banners={[]} />).container.innerHTML).toBe('');
});

test('예약과 쿠폰의 날짜, 박수, 할인을 읽기 쉬운 말로 보인다', () => {
  render(<><BookingList bookings={bookings} /><CouponList coupons={coupons} /></>);
  expect(screen.getByText('1.15(금) – 1.17(일), 2박')).toBeTruthy();
  expect(screen.getByText('10%').parentElement!.textContent).toMatch(/최대 30,000원.*2\.28\(일\)까지/);
  expect(daysUntil('2027-01-01', Date.parse('2026-12-31T14:59:00Z'))).toBe(1);
  expect(daysUntil('2027-01-01', Date.parse('2026-12-31T15:00:00Z'))).toBe(0);
});

test('로그인 창이 준 토큰으로만 예약을 읽고, 토큰을 파트너 페이지에 보내지 않는다', async () => {
  const told = vi.spyOn(window.parent, 'postMessage').mockImplementation(() => {});
  const popup = {} as Window;
  const open = vi.spyOn(window, 'open').mockReturnValue(popup);
  fetchMock.mockResolvedValue(json(200, { bookings }));
  render(<App />);
  await start('s', 'bookings');
  fireEvent.click(screen.getByText('캠핏 로그인'));
  expect(open.mock.calls[0]![0]).toBe('https://web.example/partner-widget/login?client=c1');
  const reply = (token: string, origin: string, source: unknown) =>
    act(async () => {
      const event = new MessageEvent('message', { data: { source: 'camfit-login', token }, origin });
      Object.defineProperty(event, 'source', { value: source });
      window.dispatchEvent(event);
      await new Promise((r) => setTimeout(r, 0));
    });
  await reply('bad', 'https://evil.example', popup);
  await reply('bad', 'https://web.example', window);
  expect(fetchMock).not.toHaveBeenCalled();
  await reply('t1', 'https://web.example', popup);
  expect(fetchMock.mock.calls).toEqual([['https://api.example/partner/widget/v1/bookings', { signal: expect.any(Object), headers: { 'X-Camfit-Widget-Session': 's', 'X-Camfit-Widget-User': 't1' } }]]);
  expect(screen.getByText('예시 펜션')).toBeTruthy();
  expect(JSON.stringify(told.mock.calls)).not.toContain('t1');
});

test('토큰이 끝나면 지우고 로그인 버튼을 다시 보인다. 팝업이 막히면 알린다', async () => {
  vi.spyOn(window.parent, 'postMessage').mockImplementation(() => {});
  vi.spyOn(window, 'open').mockReturnValue(null);
  saveToken('c1', 'old');
  fetchMock.mockImplementation(async () => json(401, { code: 'WIDGET_LOGIN_REQUIRED' }));
  render(<App />);
  await start('s', 'coupons');
  expect(sessionStorage.length).toBe(0);
  fireEvent.click(screen.getByText('캠핏 로그인'));
  expect(screen.getByText(/팝업을 허용해 주세요/)).toBeTruthy();
});

test('다른 위젯에서 로그인하면 이 위젯도 다시 읽는다', async () => {
  vi.spyOn(window.parent, 'postMessage').mockImplementation(() => {});
  fetchMock.mockResolvedValue(json(200, { coupons }));
  render(<App />);
  await start('s', 'coupons');
  expect(fetchMock).not.toHaveBeenCalled();
  sessionStorage.setItem('camfit-user:c1', 't2');
  await act(async () => { window.dispatchEvent(new StorageEvent('storage')); await new Promise((r) => setTimeout(r, 0)); });
  expect(screen.getByText('첫 예약 쿠폰')).toBeTruthy();
});

test('불러오지 못한 사진은 깨진 아이콘을 남기지 않는다', () => {
  const { container } = render(<BookingList bookings={bookings.slice(0, 1)} />);
  fireEvent.error(container.querySelector('img')!);
  expect(container.querySelector('img')).toBeNull();
});
