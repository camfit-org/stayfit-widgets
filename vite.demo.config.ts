import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { mockApi } from './demo/mock-api';

/**
 * 데모. 파트너 페이지는 127.0.0.1, 위젯과 가짜 API 는 localhost 로 열어 서로 다른 Origin 이 되게 한다.
 * 실제 서비스처럼 교차 사이트 규칙이 적용된다
 */
export default defineConfig({
  plugins: [react(), mockApi()],
  define: {
    // 환경변수를 주면 가짜 API 대신 실제 캠핏 API 와 웹에 연결한다. 이때 partner.html 에도 ?key=공개키&api=주소 를 붙인다
    'import.meta.env.VITE_API_BASE': JSON.stringify(process.env.VITE_API_BASE ?? 'http://localhost:5190'),
    'import.meta.env.VITE_WEB_ORIGIN': JSON.stringify(process.env.VITE_WEB_ORIGIN ?? 'http://localhost:5190'),
  },
  server: { port: 5190, strictPort: true, host: true, open: 'http://127.0.0.1:5190/demo/partner.html' },
});
