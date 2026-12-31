const DAY = ['일', '월', '화', '수', '목', '금', '토'];

/** '2027-01-15' → '1.15(금)'. 날짜 글자만 다뤄 기기 시간대에 흔들리지 않는다 */
export const shortDate = (date: string): string => {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return `${m}.${d}(${DAY[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]})`;
};
export const nightsBetween = (from: string, to: string): number => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
/** 한국 날짜로 오늘. YYYY-MM-DD */
export const koreanToday = (now = Date.now()): string => new Date(now + 9 * 3_600_000).toISOString().slice(0, 10);
/** 한국 날짜로 오늘부터 며칠 남았는지 */
export const daysUntil = (date: string, now = Date.now()): number => nightsBetween(koreanToday(now), date);
export const addDays = (date: string, days: number): string => new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10);
/** 0(일)~6(토) */
export const weekdayOf = (date: string): number => new Date(date).getUTCDay();
/** '2027-01-15' → '2027년 1월 15일 금요일'. 화면을 읽어 주는 기기에 쓴다 */
export const longDate = (date: string): string => {
  const [y, m, d] = date.split('-').map(Number);
  return `${y}년 ${m}월 ${d}일 ${DAY[weekdayOf(date)]}요일`;
};
export const won = (price: number): string => `${price.toLocaleString('ko-KR')}원`;
