import { StayRejected, type Banner, type Booking, type Coupon, type Exhibition, type People, type Place, type PlaceDetail, type Stay } from '../components';

/*
 * 캠핏 주소는 빌드할 때 박는다. 파트너 페이지에서 받으면 안 된다.
 * 나쁜 페이지가 자기 서버 주소를 넣어 고객 토큰을 받아 갈 수 있다
 */
const API_BASE = import.meta.env.VITE_API_BASE ?? '';
export const WEB_ORIGIN = import.meta.env.VITE_WEB_ORIGIN ?? '';

export class SessionExpired extends Error {}
export class LoginRequired extends Error {}

/** 캠핏 위젯 API 의 응답 */
interface Responses {
  exhibitions: { exhibitions: Exhibition[] };
  banners: { banners: Banner[] };
  bookings: { bookings: Booking[] };
  coupons: { coupons: Coupon[] };
}

async function get<T>(path: string, session: string, userToken?: string): Promise<T> {
  const res = await fetch(`${API_BASE}/partner/widget/v1/${path}`, {
    headers: { 'X-Camfit-Widget-Session': session, ...(userToken && { 'X-Camfit-Widget-User': userToken }) },
  });
  if (res.status === 401) {
    const { code } = (await res.json().catch(() => ({}))) as { code?: string };
    throw code === 'WIDGET_LOGIN_REQUIRED' ? new LoginRequired() : new SessionExpired();
  }
  if (res.status === 400) throw new StayRejected();
  if (!res.ok) throw new Error(`위젯 데이터를 읽지 못했습니다(${res.status})`);
  return (await res.json()) as T;
}

export const load = <K extends keyof Responses>(widget: K, session: string, userToken?: string): Promise<Responses[K]> => get(widget, session, userToken);

export const loadPlaces = async (session: string): Promise<Place[]> => (await get<{ places: Place[] }>('places', session)).places;
export const loadPlace = (session: string, campId: string): Promise<PlaceDetail> => get(`places/${encodeURIComponent(campId)}`, session);
export const loadStay = (session: string, campId: string, checkIn: string, checkOut: string, { adults, teens, children }: People): Promise<Stay> =>
  get(`places/${encodeURIComponent(campId)}/stay?${new URLSearchParams({ checkIn, checkOut, adults: String(adults), teens: String(teens), children: String(children) })}`, session);
