import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import { koreanToday } from '../src/components/format';
import type { Created, NewBooking, Order, PayOrder } from '../src/components';
import { banners, bookings, coupons, exhibitions, placeDetail, places, quoteOf, stayOf } from '../src/guide/samples';

/** 가짜 캠핏 API. 경로, 헤더, 거절 규칙을 실제 API 와 같게 맞춘다 */
const KEY = 'pk_demo_demo_demo_demo_demo';
/** 데모 페이지와, 이 PC 에서 띄운 파트너 사이트(4000번) */
const partnerOrigins = (port: number) => [`http://127.0.0.1:${port}`, 'http://localhost:4000', 'http://localhost:4010'];
const SESSION = 'cfw_demo';
const USER = 'cfwu_demo';
/** 캠핏 로그인 창을 대신한다. 실제 창은 camfit-front src/pages/PartnerWidgetLogin */
const LOGIN_PAGE = `<!doctype html><meta charset="utf-8"><title>캠핏 로그인(가짜)</title><body style="font:16px sans-serif;padding:48px;text-align:center"><p>데모용 가짜 로그인 창입니다</p><button style="font:inherit;padding:12px 24px" onclick="opener.postMessage({source:'camfit-login',token:'${USER}'},location.origin);window.close()">로그인</button>`;

type Answer = [status: number, body: unknown];
/** 요청 사항에 이 가운데 하나를 적으면 그렇게 거절한다. PAYMENT_FAILED 와 CONFIRM_UNKNOWN 은 승인할 때, 나머지는 예약을 만들 때다 */
const REFUSALS: Record<string, Answer> = {
  SOLD_OUT: [409, { code: 'SOLD_OUT', message: '방금 예약이 마감됐어요' }],
  NOT_SUPPORTED: [409, { code: 'NOT_SUPPORTED', message: '위젯에서 예약할 수 없는 객실이에요' }],
  NOT_LINKED: [404, { code: 'NOT_LINKED', message: '지금은 예약할 수 없는 숙소예요' }],
  IDENTITY_REQUIRED: [403, { code: 'IDENTITY_REQUIRED', message: '본인 인증이 필요한 숙소예요' }],
  PRICE_CHANGED: [409, { code: 'PRICE_CHANGED', message: '금액이 바뀌었어요' }],
  INVALID_DATES: [400, { code: 'INVALID_DATES', message: '예약할 수 없는 날짜예요' }],
  INVALID_PEOPLE: [400, { code: 'INVALID_PEOPLE', message: '예약할 수 없는 인원이에요' }],
  INVALID_REQUEST: [400, { code: 'INVALID_REQUEST', message: '예약자 정보를 다시 확인해 주세요' }],
  UNAVAILABLE: [503, { code: 'UNAVAILABLE', message: '지금은 예약할 수 없어요. 잠시 후 다시 시도해 주세요' }],
  SECURITY_CHECK_FAILED: [403, { code: 'SECURITY_CHECK_FAILED', message: '보안 확인을 마치지 못했어요. 잠시 후 다시 시도해 주세요' }],
  RATE_LIMITED: [429, { code: 'RATE_LIMITED', message: '요청이 많아요. 잠시 후 다시 시도해 주세요' }],
};
const PAYMENT_FAILED: Answer = [402, { code: 'PAYMENT_FAILED', message: '카드 한도를 넘었어요' }];

/** 결제까지 흉내 낸다. 토스페이먼츠 화면은 공개 시험 키로 실제로 열리지만, 여기서는 승인을 요청하지 않아 결제되지 않는다 */
const made = new Map<string, Created & { status: 'pending' | 'paid' | 'cancelled'; request: string }>();
const byKey = new Map<string, Created>();
const checkoutApi = (path: string, method: string, key: string, body: unknown): Answer => {
  if (path === '/quote') {
    const quote = quoteOf(body as Order);
    return quote ? [200, quote] : REFUSALS.SOLD_OUT!;
  }
  if (path === '') {
    if (!/^[\w-]{16,128}$/.test(key)) return [400, { code: 'BAD_REQUEST', message: '요청이 올바르지 않아요' }];
    const again = byKey.get(key);
    if (again) return [200, again];
    const booking = body as NewBooking;
    const quote = quoteOf(booking);
    if (!quote) return REFUSALS.SOLD_OUT!;
    if (REFUSALS[booking.request]) return REFUSALS[booking.request]!;
    if (quote.price.total !== booking.total) return REFUSALS.PRICE_CHANGED!;
    const detail = placeDetail(booking.campId)!;
    const created: Created = {
      bookingId: `b-${randomUUID()}`,
      paymentId: `p-${randomUUID()}`,
      amount: booking.total,
      orderName: `${detail.place.name} ${detail.rooms.find(({ id }) => id === booking.zoneId)!.name}`,
      expiresAt: new Date(Date.now() + 600_000).toISOString(),
      done: false,
    };
    byKey.set(key, created);
    made.set(created.bookingId, { ...created, status: 'pending', request: booking.request });
    return [200, created];
  }
  const [, bookingId = '', action] = /^\/([\w-]+)(?:\/(confirm|cancel))?$/.exec(path) ?? [];
  const booking = made.get(bookingId);
  if (!booking) return [404, { code: 'BOOKING_NOT_FOUND', message: '예약을 찾지 못했어요' }];
  if (!action && method === 'GET') return [200, { status: booking.status, price: booking.amount }];
  const { paymentId, amount } = body as PayOrder;
  if (paymentId !== booking.paymentId) return [404, { code: 'BOOKING_NOT_FOUND', message: '예약을 찾지 못했어요' }];
  if (action === 'cancel') {
    if (booking.status === 'paid') return [409, { code: 'ALREADY_PAID', message: '이미 결제한 예약이에요' }];
    booking.status = 'cancelled';
    return [200, { status: 'cancelled' }];
  }
  if (booking.request === 'CONFIRM_UNKNOWN') return [409, { code: 'CONFIRM_UNKNOWN', message: '결제 결과를 확인하고 있어요' }];
  if (booking.status === 'cancelled' || amount !== booking.amount || booking.request === 'PAYMENT_FAILED') return PAYMENT_FAILED;
  booking.status = 'paid';
  return [200, { status: 'paid', price: booking.amount }];
};
const readBody = async (req: IncomingMessage): Promise<unknown> => {
  let text = '';
  for await (const chunk of req) text += String(chunk);
  return JSON.parse(text || '{}') as unknown;
};

const isDate = (text: string) => /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(text));

export const mockApi = (port: number): Plugin => ({
  name: 'camfit-mock-api',
  configureServer(server) {
    server.middlewares.use((req: IncomingMessage, res: ServerResponse, next: () => void) => {
      const { pathname: path, searchParams: query } = new URL(req.url ?? '/', 'http://localhost');
      if (path === '/partner-widget/login') {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        return res.end(LOGIN_PAGE);
      }
      if (!path.startsWith('/partner/')) return next();
      res.setHeader('Access-Control-Allow-Origin', req.headers.origin ?? '*');
      res.setHeader('Access-Control-Allow-Headers', 'X-Camfit-Key, X-Camfit-Widget-Session, X-Camfit-Widget-User, Content-Type, Idempotency-Key');
      const send = (status: number, body: unknown) => {
        res.statusCode = status;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify(body));
      };
      if (req.method === 'OPTIONS') return send(200, {});
      if (path === '/partner/web/v1/widget/session') {
        if (req.headers['x-camfit-key'] !== KEY) return send(401, { code: 'UNAUTHORIZED' });
        if (!partnerOrigins(port).includes(req.headers.origin ?? '')) return send(403, { code: 'ORIGIN_NOT_ALLOWED' });
        return send(200, { clientId: 'demo', session: SESSION, expiresAt: new Date(Date.now() + 600_000).toISOString() });
      }
      if (req.headers['x-camfit-widget-session'] !== SESSION) return send(401, { code: 'WIDGET_SESSION_INVALID' });
      if (path === '/partner/widget/v1/exhibitions') return send(200, { exhibitions });
      if (path === '/partner/widget/v1/banners') return send(200, { banners });
      if (path === '/partner/widget/v1/places') return send(200, { places });
      const [, campId = '', wantsStay] = /^\/partner\/widget\/v1\/places\/([^/]+)(\/stay)?$/.exec(path) ?? [];
      if (campId && !wantsStay) {
        const detail = placeDetail(campId);
        return detail ? send(200, detail) : send(404, { code: 'NOT_FOUND' });
      }
      if (campId) {
        const checkIn = query.get('checkIn') ?? '';
        const checkOut = query.get('checkOut') ?? '';
        if (!isDate(checkIn) || !isDate(checkOut) || checkIn < koreanToday() || checkOut <= checkIn) return send(400, { code: 'BAD_REQUEST' });
        const [adults, teens, children] = ['adults', 'teens', 'children'].map((name) => Number(query.get(name) ?? 0)) as [number, number, number];
        const stay = stayOf(campId, checkIn, checkOut, { adults, teens, children });
        return stay ? send(200, stay) : send(404, { code: 'NOT_FOUND' });
      }
      if (req.headers['x-camfit-widget-user'] !== USER) return send(401, { code: 'WIDGET_LOGIN_REQUIRED' });
      const checkout = /^\/partner\/widget\/v1\/checkout(\/.*)?$/.exec(path);
      if (checkout) {
        const answer = (body: unknown) => send(...checkoutApi(checkout[1] ?? '', req.method ?? 'GET', String(req.headers['idempotency-key'] ?? ''), body));
        void readBody(req).then(answer, () => send(400, { code: 'BAD_REQUEST', message: '요청이 올바르지 않아요' }));
        return undefined;
      }
      if (path === '/partner/widget/v1/bookings') return send(200, { bookings });
      if (path === '/partner/widget/v1/coupons') return send(200, { coupons });
      return send(404, { code: 'NOT_FOUND' });
    });
  },
});
