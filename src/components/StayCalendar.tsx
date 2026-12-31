import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { addDays, longDate, weekdayOf } from './format';

export interface StayDates {
  checkIn: string | null;
  checkOut: string | null;
}

const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
const firstOf = (date: string): string => `${date.slice(0, 7)}-01`;
/** n 달 뒤의 1일 */
const monthAfter = (date: string, n: number): string => {
  const [y, m] = date.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 10);
};

/** 그 달을 일요일부터 한 주씩 자른다. 다른 달의 칸은 null */
const weeksOf = (month: string): (string | null)[][] => {
  const days: (string | null)[] = Array<null>(weekdayOf(month)).fill(null);
  for (let day = month; day < monthAfter(month, 1); day = addDays(day, 1)) days.push(day);
  while (days.length % 7) days.push(null);
  return Array.from({ length: days.length / 7 }, (_, i) => days.slice(i * 7, i * 7 + 7));
};

interface Props extends StayDates {
  /** 한국 날짜로 오늘. 이보다 앞은 고를 수 없다 */
  today: string;
  /** 열리자마자 날짜에 초점을 둔다. 손님이 직접 열었을 때만 켠다 */
  autoFocus: boolean;
  onChange: (dates: StayDates) => void;
}

/** 입실일, 퇴실일 순서로 고른다. 방향키로 하루나 한 주, Page Up 과 Page Down 으로 한 달을 옮긴다 */
export function StayCalendar({ today, checkIn, checkOut, autoFocus, onChange }: Props) {
  const grid = useRef<HTMLTableElement>(null);
  // Tab 으로 닿는 날짜는 하나뿐이다. 보이는 달도 이 날짜를 따른다
  const [cursor, setCursor] = useState(checkIn && checkIn >= today ? checkIn : today);
  const follow = useRef(autoFocus);
  const month = firstOf(cursor);
  const pickingOut = checkIn !== null && checkOut === null;

  useEffect(() => {
    if (!follow.current) return;
    follow.current = false;
    grid.current?.querySelector<HTMLElement>('button[tabindex="0"]')?.focus();
  }, [cursor]);

  const clamp = (date: string) => (date < today ? today : date);
  const onKeyDown = (event: KeyboardEvent) => {
    const day = weekdayOf(cursor);
    const target: Record<string, string> = {
      ArrowLeft: addDays(cursor, -1),
      ArrowRight: addDays(cursor, 1),
      ArrowUp: addDays(cursor, -7),
      ArrowDown: addDays(cursor, 7),
      Home: addDays(cursor, -day),
      End: addDays(cursor, 6 - day),
      PageUp: monthAfter(cursor, -1),
      PageDown: monthAfter(cursor, 1),
    };
    const next = target[event.key];
    if (!next) return;
    event.preventDefault();
    if (clamp(next) === cursor) return;
    follow.current = true;
    setCursor(clamp(next));
  };
  const pick = (date: string) => {
    setCursor(date);
    onChange(pickingOut && date > checkIn ? { checkIn, checkOut: date } : { checkIn: date, checkOut: null });
  };

  const cell = (date: string) => {
    const edge = date === checkIn ? '입실일' : date === checkOut ? '퇴실일' : null;
    const inside = checkIn !== null && checkOut !== null && date > checkIn && date < checkOut;
    return (
      <button
        type="button"
        className={`cf-day${edge ? ' cf-day--edge' : ''}${inside ? ' cf-day--inside' : ''}`}
        tabIndex={date === cursor ? 0 : -1}
        disabled={date < today}
        aria-label={[longDate(date), edge].filter(Boolean).join(', ')}
        aria-current={date === today ? 'date' : undefined}
        onClick={() => pick(date)}
      >
        {Number(date.slice(8))}
      </button>
    );
  };

  return (
    <div className="cf-calendar">
      <div className="cf-calendar__nav">
        <button type="button" aria-label="이전 달" disabled={month <= firstOf(today)} onClick={() => setCursor(clamp(monthAfter(cursor, -1)))}>
          ‹
        </button>
        <strong aria-live="polite">
          {Number(month.slice(0, 4))}년 {Number(month.slice(5, 7))}월
        </strong>
        <button type="button" aria-label="다음 달" onClick={() => setCursor(monthAfter(cursor, 1))}>
          ›
        </button>
      </div>
      <table ref={grid} role="grid" aria-label={pickingOut ? '퇴실일 고르기' : '입실일 고르기'} onKeyDown={onKeyDown}>
        <thead>
          <tr>{WEEK.map((day) => <th key={day} scope="col" abbr={`${day}요일`}>{day}</th>)}</tr>
        </thead>
        <tbody>
          {weeksOf(month).map((week, i) => (
            <tr key={i}>
              {week.map((date, j) => (
                <td key={j} role="gridcell" aria-selected={date !== null && (date === checkIn || date === checkOut)}>
                  {date && cell(date)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
