import type { Banner, Booking, Coupon, Exhibition } from '../components';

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

export async function load<K extends keyof Responses>(widget: K, session: string, userToken?: string): Promise<Responses[K]> {
  const res = await fetch(`${API_BASE}/partner/widget/v1/${widget}`, {
    headers: { 'X-Camfit-Widget-Session': session, ...(userToken && { 'X-Camfit-Widget-User': userToken }) },
  });
  if (res.status === 401) {
    const { code } = (await res.json().catch(() => ({}))) as { code?: string };
    throw code === 'WIDGET_LOGIN_REQUIRED' ? new LoginRequired() : new SessionExpired();
  }
  if (!res.ok) throw new Error(`위젯 데이터를 읽지 못했습니다(${res.status})`);
  return (await res.json()) as Responses[K];
}
