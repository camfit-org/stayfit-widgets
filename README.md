# 캠핏 파트너 위젯

파트너 홈페이지에 캠핏 화면을 넣는 위젯과, 파트너 서버에서 쓰는 모듈입니다. 캠핏에 등록된 파트너만 사용할 수 있습니다.

| 위치 | 내용 |
|---|---|
| `src/sdk` | 파트너 페이지에 넣는 스크립트 |
| `src/widget` | 캠핏 주소의 iframe 안에서 열리는 화면 |
| `src/pay` | 모바일에서 새 탭으로 열리는 결제 화면 |
| `src/guide` | 컴포넌트별 가이드. 빌드하면 `/guide`에서 열린다 |
| `src/components` | 기획전, 배너, 숙소 예약, 예약 내역, 쿠폰 컴포넌트 |
| `packages/partner` | 파트너 서버용 모듈(npm `camfit-partner`) |

## 개발

Node.js 22 이상이 필요합니다.

```bash
npm install
npm run demo   # http://127.0.0.1:5190/demo/partner.html
DEMO_PORT=5191 npm run demo   # 다른 포트로 열 때
npm test
npm run build
```

데모의 결제 화면은 토스페이먼츠의 공개 시험 키로 열리며 실제로 결제되지 않습니다. 요청 사항에 `SOLD_OUT`, `NOT_SUPPORTED`, `NOT_LINKED`, `IDENTITY_REQUIRED`, `PRICE_CHANGED`, `INVALID_DATES`, `INVALID_PEOPLE`, `INVALID_REQUEST`, `UNAVAILABLE`, `SECURITY_CHECK_FAILED`, `RATE_LIMITED`, `PAYMENT_FAILED`, `CONFIRM_UNKNOWN` 가운데 하나를 적으면 그 거절을 볼 수 있습니다.

위젯을 빌드할 때는 `VITE_API_BASE`, `VITE_WEB_ORIGIN`, `VITE_WIDGET_ORIGIN`, `VITE_TOSS_CLIENT_KEY`(토스페이먼츠 결제위젯의 클라이언트 키, 공개 값)를 지정합니다. 클라이언트 키가 없으면 숙소 예약에서 결제할 수 없다고 안내합니다.

예약을 만들 때 Cloudflare Turnstile로 사람인지 확인합니다. 빌드할 때 `VITE_TURNSTILE_SITE_KEY`(공개 값)를 지정합니다. 캠핏 서버가 쓰는 비밀 키와 같은 Turnstile 위젯의 키여야 합니다. 키가 없으면 토큰 없이 요청하므로, 서버가 검사를 켜 두었으면 예약이 거절됩니다. Cloudflare Turnstile 설정에 위젯 도메인 등록 필요. 데모는 Cloudflare의 공개 시험 키를 씁니다.
