import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import { koreanToday } from '../src/components/format';
import { banners, bookings, coupons, exhibitions, SAMPLE_COUPON, placeDetail, places, stayOf } from '../src/guide/samples';

/** 가짜 캠핏 API. 경로, 헤더, 거절 규칙을 실제 API 와 같게 맞춘다 */
const KEY = 'pk_demo_demo_demo_demo_demo';
/** 데모 페이지와, 이 PC 에서 띄운 파트너 사이트(4000번) */
const PARTNER_ORIGINS = ['http://127.0.0.1:5190', 'http://localhost:4000', 'http://localhost:4010'];
const SESSION = 'cfw_demo';
const USER = 'cfwu_demo';
/** 캠핏 로그인 창을 대신한다. 실제 창은 camfit-front src/pages/PartnerWidgetLogin */
const LOGIN_PAGE = `<!doctype html><meta charset="utf-8"><title>캠핏 로그인(가짜)</title><body style="font:16px sans-serif;padding:48px;text-align:center"><p>데모용 가짜 로그인 창입니다</p><button style="font:inherit;padding:12px 24px" onclick="opener.postMessage({source:'camfit-login',token:'${USER}'},location.origin);window.close()">로그인</button>`;

/**
 * 캠핏 예약 창을 대신한다. 로그인과 결제를 눌러 보는 시늉만 한다. 주소로 받은 값은 예시 데이터와 맞을 때만 쓴다.
 * 이 파일은 데모 서버에서만 돌고 빌드에는 들어가지 않는다
 */
const bookingPage = (query: URLSearchParams): string | null => {
  const [checkIn, checkOut, state] = ['checkIn', 'checkOut', 'state'].map((key) => query.get(key) ?? '') as [string, string, string];
  if (!isDate(checkIn) || !isDate(checkOut) || !/^[\w-]+$/.test(state)) return null;
  const detail = placeDetail(query.get('campId') ?? '');
  const room = detail?.rooms.find(({ id }) => id === query.get('zoneId'));
  const total = detail && stayOf(detail.place.id, checkIn, checkOut)?.rooms.find(({ id }) => id === room?.id)?.totalPrice;
  if (!detail || !room || !total) return null;
  const price = total - SAMPLE_COUPON;
  const message = JSON.stringify({ source: 'camfit-booking', state, status: 'paid', bookingId: 'demo-booking', price, token: USER });
  return `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>캠핏 예약(가짜)</title><style>body{font:16px/1.6 sans-serif;padding:32px;text-align:center}button{font:inherit;padding:12px 24px}</style>
<p><strong>데모용 가짜 캠핏 창입니다. 실제로 결제되지 않습니다</strong></p><p>${detail.place.name.replaceAll('&', '&amp;')}<br>${room.name}<br>${checkIn} – ${checkOut}</p>
<div id="login"><button onclick="login.hidden=true;pay.hidden=false">로그인(가짜)</button></div>
<div id="pay" hidden><p>총액 ${total.toLocaleString('ko-KR')}원, 예시 쿠폰 -${SAMPLE_COUPON.toLocaleString('ko-KR')}원</p><button onclick='opener.postMessage(${message},location.origin);window.close()'>${price.toLocaleString('ko-KR')}원 결제(가짜)</button></div>`;
};

const isDate = (text: string) => /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(text));

export const mockApi = (): Plugin => ({
  name: 'camfit-mock-api',
  configureServer(server) {
    server.middlewares.use((req: IncomingMessage, res: ServerResponse, next: () => void) => {
      const { pathname: path, searchParams: query } = new URL(req.url ?? '/', 'http://localhost');
      if (path === '/partner-widget/login') {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        return res.end(LOGIN_PAGE);
      }
      if (path === '/partner-widget/booking') {
        const page = bookingPage(query);
        res.statusCode = page ? 200 : 400;
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        return res.end(page ?? '예시 데이터에 없는 예약입니다');
      }
      if (!path.startsWith('/partner/')) return next();
      res.setHeader('Access-Control-Allow-Origin', req.headers.origin ?? '*');
      res.setHeader('Access-Control-Allow-Headers', 'X-Camfit-Key, X-Camfit-Widget-Session, X-Camfit-Widget-User');
      const send = (status: number, body: unknown) => {
        res.statusCode = status;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify(body));
      };
      if (req.method === 'OPTIONS') return send(200, {});
      if (path === '/partner/web/v1/widget/session') {
        if (req.headers['x-camfit-key'] !== KEY) return send(401, { code: 'UNAUTHORIZED' });
        if (!PARTNER_ORIGINS.includes(req.headers.origin ?? '')) return send(403, { code: 'ORIGIN_NOT_ALLOWED' });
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
        const stay = stayOf(campId, checkIn, checkOut);
        return stay ? send(200, stay) : send(404, { code: 'NOT_FOUND' });
      }
      if (req.headers['x-camfit-widget-user'] !== USER) return send(401, { code: 'WIDGET_LOGIN_REQUIRED' });
      if (path === '/partner/widget/v1/bookings') return send(200, { bookings });
      if (path === '/partner/widget/v1/coupons') return send(200, { coupons });
      return send(404, { code: 'NOT_FOUND' });
    });
  },
});
