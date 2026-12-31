import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

/** 캠핏 주소에서 열리는 위젯 화면(iframe 안)과 파트너용 가이드 */
export default defineConfig({
  plugins: [react()],
  build: { rollupOptions: { input: ['widget.html', 'pay.html', 'guide.html'] } },
  test: { environment: 'jsdom', globals: true, env: { VITE_API_BASE: 'https://api.example', VITE_WEB_ORIGIN: 'https://web.example', VITE_TOSS_CLIENT_KEY: 'test_gck_docs_Ovk5rk1EwkEbP0W43n07xlzm', VITE_TURNSTILE_SITE_KEY: '1x00000000000000000000AA' } },
});
