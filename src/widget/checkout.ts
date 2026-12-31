import type { CheckoutEvents, CheckoutRequest, CheckoutWindow } from '../components';
import { isFromBooking } from '../protocol';
import { WEB_ORIGIN } from './api';

export const BOOKINGS_LINK = `${WEB_ORIGIN}/mypage/reservation`;
export const bookingLink = (bookingId: string): string => `${WEB_ORIGIN}/reservation/result/${bookingId}`;

/**
 * 캠핏 창을 열어 로그인과 결제를 맡긴다. 창이 막혔으면 null.
 * 클릭 처리 안에서 바로 불러야 브라우저가 막지 않는다.
 * 창이 닫혀도 듣기는 멈추지 않는다. 결제 결과가 닫힌 것보다 늦게 도착할 수 있다
 */
export function openCheckout(clientId: string, request: CheckoutRequest, on: CheckoutEvents & { token: (token: string) => void }): CheckoutWindow | null {
  // 시도마다 새로 만든다. 앞선 시도의 결과가 늦게 와도 이번 것으로 잘못 알지 않는다
  const state = crypto.randomUUID();
  const query = new URLSearchParams({ client: clientId, ...request, state });
  const popup = window.open(`${WEB_ORIGIN}/partner-widget/booking?${query}`, 'camfit-booking', 'popup,width=480,height=800');
  if (!popup) return null;

  const onMessage = (event: MessageEvent) => {
    if (event.source !== popup || event.origin !== WEB_ORIGIN || !isFromBooking(event.data) || event.data.state !== state) return;
    stop();
    const { bookingId, price, token } = event.data;
    if (token) on.token(token);
    on.paid({ price, link: bookingLink(bookingId) });
  };
  const watch = setInterval(() => {
    if (!popup.closed) return;
    clearInterval(watch);
    on.closed();
  }, 500);
  const stop = () => {
    clearInterval(watch);
    window.removeEventListener('message', onMessage);
  };
  window.addEventListener('message', onMessage);
  return { stop, focus: () => popup.focus() };
}
