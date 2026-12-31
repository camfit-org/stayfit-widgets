import { won } from './format';
import { Picture } from './Picture';
import { StateMessage } from './States';

export interface PlaceRoom {
  id: string;
  name: string;
  imageUrl: string | null;
  people: { base: number; max: number };
  /** '15:00' */
  checkIn: string | null;
  checkOut: string | null;
  priceFrom: number | null;
}

/** 고른 기간의 객실별 예약 가능 여부와 총액 */
export interface Stay {
  checkIn: string;
  checkOut: string;
  nights: number;
  rooms: { id: string; available: boolean; totalPrice: number | null }[];
}

/** 예약할 수 있고 총액도 아는 객실만 값을 돌려준다 */
export const totalOf = (stay: Stay, roomId: string): number | null => {
  const room = stay.rooms.find(({ id }) => id === roomId);
  return room?.available ? room.totalPrice : null;
};

const peopleText = ({ base, max }: PlaceRoom['people']): string => (max > base ? `기준 ${base}명, 최대 ${max}명` : `기준 ${base}명`);

interface Props {
  rooms: PlaceRoom[];
  /** 날짜를 고르기 전에는 idle. ready 일 때만 객실을 고를 수 있다 */
  status: 'idle' | 'loading' | 'ready' | 'failed';
  stay: Stay | null;
  selected: string | null;
  onSelect: (id: string) => void;
}

export function RoomList({ rooms, status, stay, selected, onSelect }: Props) {
  if (!rooms.length) return <StateMessage text="등록된 객실이 없어요" />;

  const card = (room: PlaceRoom) => {
    const total = stay && totalOf(stay, room.id);
    const times = [room.checkIn && `입실 ${room.checkIn}`, room.checkOut && `퇴실 ${room.checkOut}`].filter(Boolean).join(', ');
    return (
      <>
        <span className="cf-media"><Picture src={room.imageUrl} /></span>
        <span className="cf-room__body">
          <strong>{room.name}</strong>
          <span className="cf-sub">{peopleText(room.people)}</span>
          {times && <span className="cf-sub">{times}</span>}
          {status === 'idle' && room.priceFrom !== null && <span className="cf-price">{won(room.priceFrom)}부터</span>}
          {status === 'loading' && <span className="cf-sub">요금 확인 중</span>}
          {stay && (
            <span className="cf-room__foot">
              <span className={`cf-chip${total === null ? '' : ' cf-chip--point'}`}>{total === null ? '예약 불가' : '예약 가능'}</span>
              {total !== null && <span className="cf-price">{stay.nights}박 총 {won(total)}</span>}
            </span>
          )}
        </span>
      </>
    );
  };

  return (
    <ul className="cf-list" aria-label="객실" aria-busy={status === 'loading'}>
      {rooms.map((room) => {
        const open = stay !== null && totalOf(stay, room.id) !== null;
        return (
          <li key={room.id}>
            {stay ? (
              <label className={`cf-card cf-room${open ? ' cf-room--open' : ' cf-room--full'}`}>
                <input type="radio" name="cf-room" checked={selected === room.id} disabled={!open} onChange={() => onSelect(room.id)} />
                {card(room)}
              </label>
            ) : (
              <div className="cf-card cf-room">{card(room)}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
