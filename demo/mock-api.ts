import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import { banners, bookings, coupons, exhibitions } from '../src/guide/samples';

/** 가짜 캠핏 API. 경로, 헤더, 거절 규칙을 실제 API 와 같게 맞춘다 */
const KEY = 'pk_demo_demo_demo_demo_demo';
/** 데모 페이지와, 이 PC 에서 띄운 파트너 사이트(4000번) */
const PARTNER_ORIGINS = ['http://127.0.0.1:5190', 'http://localhost:4000', 'http://localhost:4010'];
const SESSION = 'cfw_demo';
const USER = 'cfwu_demo';
/** 캠핏 로그인 창을 대신한다. 실제 창은 camfit-front src/pages/PartnerWidgetLogin */
const LOGIN_PAGE = `<!doctype html><meta charset="utf-8"><title>캠핏 로그인(가짜)</title><body style="font:16px sans-serif;padding:48px;text-align:center"><p>데모용 가짜 로그인 창입니다</p><button style="font:inherit;padding:12px 24px" onclick="opener.postMessage({source:'camfit-login',token:'${USER}'},'http://localhost:5190');window.close()">로그인</button>`;

export const mockApi = (): Plugin => ({
  name: 'camfit-mock-api',
  configureServer(server) {
    server.middlewares.use((req: IncomingMessage, res: ServerResponse, next: () => void) => {
      const path = (req.url ?? '').split('?')[0] ?? '';
      if (path === '/partner-widget/login') {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        return res.end(LOGIN_PAGE);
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
      if (req.headers['x-camfit-widget-user'] !== USER) return send(401, { code: 'WIDGET_LOGIN_REQUIRED' });
      if (path === '/partner/widget/v1/bookings') return send(200, { bookings });
      if (path === '/partner/widget/v1/coupons') return send(200, { coupons });
      return send(404, { code: 'NOT_FOUND' });
    });
  },
});
