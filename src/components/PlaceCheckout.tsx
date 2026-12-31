import type { ReactNode } from 'react';
import { shortDate, won } from './format';
import { peopleLabel, type People } from './PeoplePicker';
import { Picture } from './Picture';
import type { Place } from './PlaceList';
import type { PlaceRoom, Stay } from './RoomList';

export interface CheckoutRequest extends Record<string, string> {
  campId: string;
  zoneId: string;
  checkIn: string;
  checkOut: string;
  adults: string;
  teens: string;
  children: string;
}
export interface CheckoutEvents {
  /** 결제를 마쳤다. price 는 실제 결제 금액, link 는 그 예약의 주소 */
  paid: (paid: { price: number; link: string }) => void;
  /** 창이 닫혔다. 결제를 마쳤는지는 알 수 없다 */
  closed: () => void;
}
export interface CheckoutWindow {
  /** 결과를 그만 듣는다 */
  stop: () => void;
  /** 열려 있는 창을 앞으로 가져온다 */
  focus: () => void;
}
/** 로그인과 결제를 맡는 캠핏 창 */
export interface Checkout {
  /** 막혔으면 null */
  open: (request: CheckoutRequest, on: CheckoutEvents) => CheckoutWindow | null;
  bookingsLink: string;
}

/** 고른 것. 창을 연 뒤에는 그때의 값을 그대로 보인다 */
export interface Choice {
  place: Place;
  room: PlaceRoom;
  stay: Stay;
  people: People;
  total: number;
}

function Summary({ choice: { place, room, stay, people }, priceLabel, price, note }: { choice: Choice; priceLabel: string; price: number; note?: string }) {
  const rows: [string, string][] = [
    ['입실', [shortDate(stay.checkIn), room.checkIn].filter(Boolean).join(' ')],
    ['퇴실', [shortDate(stay.checkOut), room.checkOut].filter(Boolean).join(' ')],
    ['숙박', `${stay.nights}박`],
    ['인원', peopleLabel(people)],
  ];
  return (
    <div className="cf-card">
      <div className="cf-summary__head">
        <span className="cf-media"><Picture src={room.imageUrl ?? place.imageUrl} /></span>
        <span className="cf-room__body">
          <strong>{place.name}</strong>
          <span className="cf-sub">{room.name}</span>
        </span>
      </div>
      <dl>
        {rows.map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
        <div className="cf-summary__total">
          <dt>{priceLabel}</dt>
          <dd>{won(price)}</dd>
        </div>
      </dl>
      {note && <p className="cf-sub">{note}</p>}
    </div>
  );
}

const Notice = ({ children }: { children: ReactNode }) => <div className="cf-notice" role="status">{children}</div>;
const BookingsLink = ({ href }: { href: string }) => (
  <a className="cf-link" href={href} target="_blank" rel="noopener noreferrer">
    캠핏 예약 내역 보기
  </a>
);

interface ConfirmProps {
  choice: Choice;
  /** 앞서 연 창에서 결제했을 수도 있다 */
  unsure: boolean;
  blocked: boolean;
  bookingsLink: string;
  onPay: () => void;
}

export function ConfirmStep({ choice, unsure, blocked, bookingsLink, onPay }: ConfirmProps) {
  return (
    <div className="cf-summary">
      <Summary choice={choice} priceLabel="총액" price={choice.total} note="최종 금액은 캠핏 창에서 고르는 옵션과 쿠폰에 따라 달라질 수 있어요" />
      {unsure && (
        <Notice>
          <p>앞서 연 캠핏 창에서 이미 결제했을 수 있어요. 다시 예약하기 전에 예약 내역을 확인해 주세요</p>
          <BookingsLink href={bookingsLink} />
        </Notice>
      )}
      {blocked && (
        <Notice>
          <p>캠핏 창이 막혔어요. 브라우저에서 팝업을 허용해 주세요</p>
        </Notice>
      )}
      <button type="button" className="cf-button" onClick={onPay}>
        {blocked ? '캠핏 창 다시 열기' : '예약하기'}
      </button>
      <p className="cf-sub">캠핏 창이 열리고, 그 안에서 로그인과 결제를 해요</p>
    </div>
  );
}

export function PayingStep({ choice, closed, bookingsLink, onRetry }: { choice: Choice; closed: boolean; bookingsLink: string; onRetry: () => void }) {
  return (
    <div className="cf-summary">
      {closed ? (
        <Notice>
          <span className="cf-chip cf-chip--warn">확인 필요</span>
          <p>캠핏 창이 닫혀 결제를 마쳤는지 확인하지 못했어요. 이미 결제했을 수 있으니 다시 시도하기 전에 예약 내역을 확인해 주세요</p>
          <BookingsLink href={bookingsLink} />
          <button type="button" className="cf-button cf-button--line" onClick={onRetry}>
            다시 시도하기
          </button>
        </Notice>
      ) : (
        <Notice>
          <span className="cf-chip cf-chip--point">진행 중</span>
          <p>캠핏 창에서 로그인과 결제를 진행해 주세요. 결제를 마치면 이 화면이 바뀌어요</p>
        </Notice>
      )}
      <Summary choice={choice} priceLabel="총액" price={choice.total} />
    </div>
  );
}

export function PaidStep({ choice, price, link, onRestart }: { choice: Choice; price: number; link: string; onRestart: () => void }) {
  return (
    <div className="cf-summary">
      <Notice>
        <span className="cf-chip cf-chip--point">결제 완료</span>
        <p>결제를 마쳤어요. 자세한 내용은 캠핏 예약 내역에서 볼 수 있어요</p>
        <BookingsLink href={link} />
      </Notice>
      <Summary choice={choice} priceLabel="결제 금액" price={price} />
      <button type="button" className="cf-button cf-button--line" onClick={onRestart}>
        처음으로
      </button>
    </div>
  );
}
