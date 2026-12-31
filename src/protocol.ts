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

/** 결제 탭(pay.html) → iframe. hello 는 결제에 필요한 값을 달라는 말(session 은 더 쓸 수 없는 세션), news 는 서버에 다시 물어보라는 말이다 */
export type FromPayTab = { source: 'camfit-pay'; kind: 'hello'; session?: string } | { source: 'camfit-pay'; kind: 'news'; paymentId?: string; message?: string; paymentKey?: string; unknown?: boolean };

const kindOf = (data: unknown, source: string): string | null => {
  if (typeof data !== 'object' || data === null) return null;
  const message = data as { source?: unknown; kind?: unknown };
  return message.source === source && typeof message.kind === 'string' ? message.kind : null;
};
export const isFromWidget = (data: unknown): data is FromWidget => kindOf(data, 'camfit-widget') !== null;
export const isFromLogin = (data: unknown): data is FromLogin =>
  typeof data === 'object' && data !== null && (data as FromLogin).source === 'camfit-login' && typeof (data as FromLogin).token === 'string';
export const isFromPayTab = (data: unknown): data is FromPayTab => kindOf(data, 'camfit-pay') !== null;
export const isToWidget = (data: unknown): data is ToWidget => kindOf(data, 'camfit-sdk') !== null;
