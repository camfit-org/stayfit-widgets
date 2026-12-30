# camfit-partner

캠핏 파트너 서버에서 쓰는 Node.js 모듈입니다. 캠핏 로그인(OAuth), 토큰 갱신, 요청 서명을 처리합니다.

캠핏에 등록된 파트너만 사용할 수 있습니다. 비밀 키를 쓰므로 브라우저 코드에 넣지 마세요.

```bash
npm install camfit-partner
```

## 설정

```ts
import { CamfitPartner } from 'camfit-partner';

const camfit = new CamfitPartner({
  clientId: process.env.CAMFIT_CLIENT_ID!,
  keyId: process.env.CAMFIT_KEY_ID!,
  secret: process.env.CAMFIT_SECRET!,
  redirectUri: 'https://example.com/camfit/callback', // 캠핏에 등록한 주소와 같아야 합니다
});
```

## 로그인

```ts
// 1. 로그인 시작: state와 codeVerifier를 서버 세션에 저장하고 url로 이동시킵니다
const { url, state, codeVerifier } = camfit.startLogin();

// 2. redirect URI로 돌아온 요청을 처리합니다. 고객이 취소하면 null입니다
const tokens = await camfit.finishLogin(query, { state, codeVerifier });
```

## API 호출

```ts
// 만료가 가까우면 토큰을 갱신하고, 새 토큰을 저장합니다
const fresh = await camfit.freshTokens(tokens, (next) => saveTokens(next));

const user = await camfit.userInfo(fresh);
const bookings = await camfit.get('/bookings', { tokens: fresh });
```

오류는 `CamfitError`로 던집니다. `code`가 `invalid_grant`이면 고객이 다시 로그인해야 합니다.
