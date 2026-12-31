const DAY = ['일', '월', '화', '수', '목', '금', '토'];

/** '2027-01-15' → '1.15(금)'. 날짜 글자만 다뤄 기기 시간대에 흔들리지 않는다 */
export const shortDate = (date: string): string => {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return `${m}.${d}(${DAY[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]})`;
};
export const nightsBetween = (from: string, to: string): number => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
/** 한국 날짜로 오늘부터 며칠 남았는지 */
export const daysUntil = (date: string, now = Date.now()): number => nightsBetween(new Date(now + 9 * 3_600_000).toISOString().slice(0, 10), date);
export const won = (price: number): string => `${price.toLocaleString('ko-KR')}원`;
