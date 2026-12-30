import { defineConfig } from 'vite';

/** 파트너 페이지에 넣는 스크립트. 파트너 페이지를 무겁게 하지 않도록 React 없이 만든다 */
export default defineConfig({
  build: {
    emptyOutDir: false,
    lib: { entry: 'src/sdk/index.ts', name: 'CamfitSdk', formats: ['iife'], fileName: () => 'camfit-widgets.js' },
  },
});
