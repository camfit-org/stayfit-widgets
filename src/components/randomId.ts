/** 영문 소문자와 숫자 32자 이상. crypto.randomUUID 는 오래된 브라우저와 http 주소에 없다 */
export const randomId = (): string => {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('');
};
