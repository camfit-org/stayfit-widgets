/** 파트너 페이지의 SDK 와 캠핏 iframe 이 주고받는 말. 두 쪽이 같은 파일을 쓴다 */

export const WIDGET_TYPES = ['exhibitions', 'banners', 'places', 'bookings', 'coupons'] as const;
export type WidgetType = (typeof WIDGET_TYPES)[number];

/** 파트너가 바꿀 수 있는 모양은 이 넷뿐이다 */
export interface WidgetTheme {
  /** 강조색. #RRGGBB */
  accent?: string;
  /** 모서리 둥글기(px). 0~24 */
  radius?: number;
  /** 글꼴 이름. 손님 기기에 있는 글꼴만 적용된다 */
  font?: string;
  /** 어두운 배경 위에 놓을 때 true */
  dark?: boolean;
}

/** iframe → SDK */
export type FromWidget =
  | { source: 'camfit-widget'; kind: 'ready' }
  | { source: 'camfit-widget'; kind: 'height'; height: number }
  | { source: 'camfit-widget'; kind: 'session-expired' };

/** SDK → iframe */
export type ToWidget =
  | { source: 'camfit-sdk'; kind: 'start'; widget: WidgetType; clientId: string; session: string; theme: WidgetTheme }
  | { source: 'camfit-sdk'; kind: 'failed' };

/** 캠핏 로그인 창(/partner-widget/login) → iframe. 파트너 페이지에는 가지 않는다 */
export interface FromLogin {
  source: 'camfit-login';
  token: string;
}

/** 캠핏 예약 창(/partner-widget/booking) → iframe. 결제를 마쳤을 때만 온다. 파트너 페이지에는 가지 않는다 */
export interface FromBooking {
  source: 'camfit-booking';
  /** 창을 열 때 준 값 그대로. 어느 시도의 결과인지 가린다 */
  state: string;
  status: 'paid';
  bookingId: string;
  /** 실제 결제 금액(원) */
  price: number;
  token: string | null;
}

const kindOf = (data: unknown, source: string): string | null => {
  if (typeof data !== 'object' || data === null) return null;
  const message = data as { source?: unknown; kind?: unknown };
  return message.source === source && typeof message.kind === 'string' ? message.kind : null;
};
export const isFromWidget = (data: unknown): data is FromWidget => kindOf(data, 'camfit-widget') !== null;
export const isFromLogin = (data: unknown): data is FromLogin =>
  typeof data === 'object' && data !== null && (data as FromLogin).source === 'camfit-login' && typeof (data as FromLogin).token === 'string';
export const isFromBooking = (data: unknown): data is FromBooking => {
  if (typeof data !== 'object' || data === null) return false;
  const { source, state, status, bookingId, price, token } = data as Record<string, unknown>;
  return (
    source === 'camfit-booking' &&
    status === 'paid' &&
    typeof state === 'string' &&
    // 주소에 붙이는 값이라 글자 종류까지 본다
    typeof bookingId === 'string' && /^[\w-]{1,64}$/.test(bookingId) &&
    typeof price === 'number' && Number.isSafeInteger(price) && price >= 0 &&
    (token === null || (typeof token === 'string' && token !== ''))
  );
};
export const isToWidget = (data: unknown): data is ToWidget => kindOf(data, 'camfit-sdk') !== null;
