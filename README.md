# 캠핏 파트너 위젯

파트너 홈페이지에 캠핏 화면을 넣는 위젯과, 파트너 서버에서 쓰는 모듈입니다. 캠핏에 등록된 파트너만 사용할 수 있습니다.

| 위치 | 내용 |
|---|---|
| `src/sdk` | 파트너 페이지에 넣는 스크립트 |
| `src/widget` | 캠핏 주소의 iframe 안에서 열리는 화면 |
| `src/guide` | 컴포넌트별 가이드. 빌드하면 `/guide`에서 열린다 |
| `src/components` | 기획전, 배너, 숙소 예약, 예약 내역, 쿠폰 컴포넌트 |
| `packages/partner` | 파트너 서버용 모듈(npm `camfit-partner`) |

## 개발

Node.js 22 이상이 필요합니다.

```bash
npm install
npm run demo   # http://127.0.0.1:5190/demo/partner.html
npm test
npm run build
```

위젯을 빌드할 때는 `VITE_API_BASE`, `VITE_WEB_ORIGIN`, `VITE_WIDGET_ORIGIN`을 지정합니다.
