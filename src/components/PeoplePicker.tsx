/** 고른 인원. 성인 없이는 예약할 수 없다 */
export interface People {
  adults: number;
  teens: number;
  children: number;
}

/** 캠핏 앱의 기본 인원과 같다 */
export const DEFAULT_PEOPLE: People = { adults: 2, teens: 0, children: 0 };

const KINDS: [keyof People, string, number][] = [
  ['adults', '성인', 1],
  ['teens', '청소년', 0],
  ['children', '미취학 아동', 0],
];
/** 캠핏 앱이 종류마다 받는 최대 인원 */
const MAX = 30;

export const peopleLabel = (people: People): string =>
  KINDS.filter(([key]) => people[key] > 0).map(([key, name]) => `${name} ${people[key]}명`).join(', ');

export function PeoplePicker({ people, onChange }: { people: People; onChange: (people: People) => void }) {
  return (
    <div className="cf-card cf-people">
      {KINDS.map(([key, name, min]) => (
        <div key={key} role="group" aria-label={name}>
          <span>{name}</span>
          <button type="button" aria-label={`${name} 줄이기`} disabled={people[key] <= min} onClick={() => onChange({ ...people, [key]: people[key] - 1 })}>
            −
          </button>
          <strong aria-live="polite">{people[key]}</strong>
          <button type="button" aria-label={`${name} 늘리기`} disabled={people[key] >= MAX} onClick={() => onChange({ ...people, [key]: people[key] + 1 })}>
            +
          </button>
        </div>
      ))}
    </div>
  );
}
