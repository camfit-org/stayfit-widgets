const DAY = ['일', '월', '화', '수', '목', '금', '토'];

/** '2027-01-15' → '1.15(금)'. 날짜 글자만 다뤄 기기 시간대에 흔들리지 않는다 */
export const shortDate = (date: string): string => {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return `${m}.${d}(${DAY[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]})`;
};
export const nightsBetween = (from: string, to: string): number => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
export const won = (price: number): string => `${price.toLocaleString('ko-KR')}원`;
