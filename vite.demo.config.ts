import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { mockApi } from './demo/mock-api';

const PORT = Number(process.env.DEMO_PORT ?? 5190);
/** 토스페이먼츠 문서에 공개된 시험 키. 실제로 결제되지 않는다 */
const TOSS_TEST_KEY = 'test_gck_docs_Ovk5rk1EwkEbP0W43n07xlzm';
/** Cloudflare 문서에 공개된 시험 키. 늘 통과한다 */
const TURNSTILE_TEST_KEY = '1x00000000000000000000AA';

/**
 * 데모. 파트너 페이지는 127.0.0.1, 위젯과 가짜 API 는 localhost 로 열어 서로 다른 Origin 이 되게 한다.
 * 실제 서비스처럼 교차 사이트 규칙이 적용된다
 */
export default defineConfig({
  plugins: [react(), mockApi(PORT)],
  define: {
    // 환경변수를 주면 가짜 API 대신 실제 캠핏 API 와 웹에 연결한다. 이때 partner.html 에도 ?key=공개키&api=주소 를 붙인다
    'import.meta.env.VITE_API_BASE': JSON.stringify(process.env.VITE_API_BASE ?? `http://localhost:${PORT}`),
    'import.meta.env.VITE_WEB_ORIGIN': JSON.stringify(process.env.VITE_WEB_ORIGIN ?? `http://localhost:${PORT}`),
    'import.meta.env.VITE_TOSS_CLIENT_KEY': JSON.stringify(process.env.VITE_TOSS_CLIENT_KEY ?? TOSS_TEST_KEY),
    'import.meta.env.VITE_TURNSTILE_SITE_KEY': JSON.stringify(process.env.VITE_TURNSTILE_SITE_KEY ?? TURNSTILE_TEST_KEY),
  },
  server: { port: PORT, strictPort: true, host: true, open: `http://127.0.0.1:${PORT}/demo/partner.html` },
});
