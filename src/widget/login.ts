import { isFromLogin } from '../protocol';
import { WEB_ORIGIN } from './api';

/*
 * 고객 토큰은 이 iframe 의 sessionStorage 에만 둔다. 파트너 페이지는 읽을 수 없고, 탭을 닫으면 없어진다.
 * 같은 페이지의 다른 캠핏 위젯은 storage 이벤트로 로그인을 함께 안다. 저장이 막힌 브라우저에서는 메모리로만 쓴다
 */
const memory = new Map<string, string>();
const keyOf = (clientId: string) => `camfit-user:${clientId}`;

export function savedToken(clientId: string): string | undefined {
  try {
    return sessionStorage.getItem(keyOf(clientId)) ?? memory.get(clientId);
  } catch {
    return memory.get(clientId);
  }
}

export function saveToken(clientId: string, token: string | null): void {
  if (token) memory.set(clientId, token);
  else memory.delete(clientId);
  try {
    if (token) sessionStorage.setItem(keyOf(clientId), token);
    else sessionStorage.removeItem(keyOf(clientId));
  } catch {
    // 저장이 막혀 있으면 위의 메모리 값으로 이어 간다
  }
}

/** 로그인 창을 연다. 팝업이 막혔으면 null, 열었으면 그만 듣는 함수를 돌려준다 */
export function openLogin(clientId: string, onToken: (token: string) => void): (() => void) | null {
  const popup = window.open(`${WEB_ORIGIN}/partner-widget/login?client=${encodeURIComponent(clientId)}`, 'camfit-login', 'popup,width=480,height=720');
  if (!popup) return null;
  const onMessage = (event: MessageEvent) => {
    if (event.source !== popup || event.origin !== WEB_ORIGIN || !isFromLogin(event.data)) return;
    stop();
    onToken(event.data.token);
  };
  const stop = () => window.removeEventListener('message', onMessage);
  window.addEventListener('message', onMessage);
  return stop;
}
