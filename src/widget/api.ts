import { LoginRequired, Refused, StayRejected, type Banner, type Booking, type BookingStatus, type Coupon, type Created, type Exhibition, type NewBooking, type Order, type PayOrder, type People, type Place, type PlaceDetail, type Quote, type Stay } from '../components';

/*
 * 캠핏 주소는 빌드할 때 박는다. 파트너 페이지에서 받으면 안 된다.
 * 나쁜 페이지가 자기 서버 주소를 넣어 고객 토큰을 받아 갈 수 있다
 */
const API_BASE = import.meta.env.VITE_API_BASE ?? '';
export const WEB_ORIGIN = import.meta.env.VITE_WEB_ORIGIN ?? '';

export class SessionExpired extends Error {}

/** 캠핏 위젯 API 의 응답 */
interface Responses {
  exhibitions: { exhibitions: Exhibition[] };
  banners: { banners: Banner[] };
  bookings: { bookings: Booking[] };
  coupons: { coupons: Coupon[] };
}

/** 고객이 로그인한 뒤의 호출에 싣는 값 */
export interface Auth {
  session: string;
  token: string;
}
/** 결제사 승인까지 기다리는 호출이 있어 넉넉히 둔다 */
const POST_TIMEOUT_MS = 45_000;
const GET_TIMEOUT_MS = 20_000;
const timeout = (ms: number): AbortSignal => {
  if (typeof AbortSignal.timeout === 'function') return AbortSignal.timeout(ms);
  const controller = new AbortController();
  setTimeout(() => controller.abort(), ms);
  return controller.signal;
};

async function call<T>(path: string, session: string, userToken?: string, post?: { body: unknown; key?: string }): Promise<T> {
  const res = await fetch(`${API_BASE}/partner/widget/v1/${path}`, {
    signal: timeout(post ? POST_TIMEOUT_MS : GET_TIMEOUT_MS),
    ...(post && { method: 'POST', body: JSON.stringify(post.body) }),
    headers: {
      'X-Camfit-Widget-Session': session,
      ...(userToken && { 'X-Camfit-Widget-User': userToken }),
      ...(post && { 'Content-Type': 'application/json' }),
      ...(post?.key && { 'Idempotency-Key': post.key }),
    },
  });
  if (res.ok) return (await res.json()) as T;
  const { code = '', message } = (await res.json().catch(() => ({}))) as { code?: string; message?: string };
  if (res.status === 401) throw code === 'WIDGET_LOGIN_REQUIRED' ? new LoginRequired() : new SessionExpired();
  throw new Refused(code, message, res.status);
}

export const load = <K extends keyof Responses>(widget: K, session: string, userToken?: string): Promise<Responses[K]> => call(widget, session, userToken);

export const loadPlaces = async (session: string): Promise<Place[]> => (await call<{ places: Place[] }>('places', session)).places;
export const loadPlace = (session: string, campId: string): Promise<PlaceDetail> => call(`places/${encodeURIComponent(campId)}`, session);
export const loadStay = async (session: string, campId: string, checkIn: string, checkOut: string, { adults, teens, children }: People): Promise<Stay> => {
  const query = new URLSearchParams({ checkIn, checkOut, adults: String(adults), teens: String(teens), children: String(children) });
  try {
    return await call(`places/${encodeURIComponent(campId)}/stay?${query}`, session);
  } catch (error) {
    throw error instanceof Refused && error.status === 400 ? new StayRejected() : error;
  }
};

const bookingPath = ({ bookingId }: PayOrder): string => `checkout/${encodeURIComponent(bookingId)}`;
export const quoteOrder = ({ session, token }: Auth, order: Order): Promise<Quote> => call('checkout/quote', session, token, { body: order });
/** nonce 는 Turnstile 토큰. 받지 못했으면 빼고 보내고 서버의 판정을 따른다 */
export const createBooking = ({ session, token }: Auth, booking: NewBooking, key: string, nonce: string | null): Promise<Created> =>
  call('checkout', session, token, { body: { ...booking, ...(nonce && { nonce }) }, key });
export const confirmPayment = ({ session, token }: Auth, order: PayOrder): Promise<{ price: number }> =>
  call(`${bookingPath(order)}/confirm`, session, token, { body: { paymentId: order.paymentId, paymentKey: order.paymentKey, amount: order.amount } });
export const cancelBooking = ({ session, token }: Auth, order: PayOrder): Promise<unknown> => call(`${bookingPath(order)}/cancel`, session, token, { body: { paymentId: order.paymentId } });
export const bookingStatus = ({ session, token }: Auth, order: PayOrder): Promise<BookingStatus> => call(bookingPath(order), session, token);
