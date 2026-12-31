import { nightsBetween, shortDate, won } from './format';
import { Picture } from './Picture';
import { StateMessage } from './States';

export interface Booking {
  id: string;
  placeName: string;
  roomName: string;
  imageUrl: string | null;
  /** YYYY-MM-DD */
  checkIn: string;
  checkOut: string;
  price: number;
  status: 'checking' | 'pending' | 'upcoming' | 'done' | 'cancelled' | 'transferred';
  link: string;
}

const STATUS = { checking: '자리 확인 중', pending: '결제 대기', upcoming: '이용 예정', done: '이용 완료', cancelled: '취소됨', transferred: '양도 완료' } as const;

const CHIP: Partial<Record<Booking['status'], string>> = { upcoming: ' cf-chip--point', checking: ' cf-chip--warn', pending: ' cf-chip--warn' };

export function BookingList({ bookings }: { bookings: Booking[] }) {
  if (!bookings.length) return <StateMessage text="예약 내역이 없어요" />;
  return (
    <ul className="cf-list" aria-label="예약 내역">
      {bookings.map((b) => (
        <li key={b.id}>
          <a className={`cf-card cf-booking cf-booking--${b.status}`} href={b.link} target="_blank" rel="noopener noreferrer">
            <span className="cf-media"><Picture src={b.imageUrl} /></span>
            <span className="cf-booking__body">
              <span className={`cf-chip${CHIP[b.status] ?? ''}`}>{STATUS[b.status]}</span>
              <strong>{b.placeName}</strong>
              <span className="cf-sub">{b.roomName}</span>
              <span className="cf-booking__foot">
                <span>
                  {shortDate(b.checkIn)} – {shortDate(b.checkOut)}, {nightsBetween(b.checkIn, b.checkOut)}박
                </span>
                <span>{won(b.price)}</span>
              </span>
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}
