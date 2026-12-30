import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

/** 캠핏 주소에서 열리는 위젯 화면(iframe 안) */
export default defineConfig({
  plugins: [react()],
  build: { rollupOptions: { input: 'widget.html' } },
  test: { environment: 'jsdom', globals: true, env: { VITE_API_BASE: 'https://api.example', VITE_WEB_ORIGIN: 'https://web.example' } },
});
