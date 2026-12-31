import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { koreanToday, nightsBetween, shortDate, won } from './format';
import { Picture } from './Picture';
import { DEFAULT_PEOPLE, PeoplePicker, type People } from './PeoplePicker';
import { ConfirmStep, PaidStep, PayingStep, type Checkout, type CheckoutWindow, type Choice } from './PlaceCheckout';
import { PlaceList, PlaceText, type Place, type PlaceDetail } from './PlaceList';
import { RoomList, totalOf, type Stay } from './RoomList';
import { Skeleton, StateMessage } from './States';
import { StayCalendar, type StayDates } from './StayCalendar';
import { useLoad } from './useLoad';

/** 숙소 정보를 읽는 길. 위젯은 캠핏 API, 가이드는 예시 값을 넣는다 */
export interface PlaceSource {
  places: () => Promise<Place[]>;
  place: (id: string) => Promise<PlaceDetail>;
  stay: (id: string, checkIn: string, checkOut: string, people: People) => Promise<Stay>;
}

/** 서버가 그 날짜로는 조회할 수 없다고 답했다. 다시 시도해도 같으므로 날짜를 바꾸게 한다 */
export class StayRejected extends Error {}

const NO_DATES: StayDates = { checkIn: null, checkOut: null };

const samePeople = (a: People, b: People) => a.adults === b.adults && a.teens === b.teens && a.children === b.children;
const sameChoice = (a: Choice, b: Choice) => a.place.id === b.place.id && a.room.id === b.room.id && a.stay.checkIn === b.stay.checkIn && a.stay.checkOut === b.stay.checkOut && samePeople(a.people, b.people);

/** 캠핏 창을 연 시도 하나 */
interface Attempt {
  choice: Choice;
  closed: boolean;
  paid: { price: number; link: string } | null;
  /** 앞 단계로 돌아가면 false. 결제를 마쳤다고 오면 어디에 있든 다시 보인다 */
  shown: boolean;
}

interface Props {
  source: PlaceSource;
  checkout: Checkout;
  /** 화면이 바뀔 때마다 부른다. 위젯이 iframe 높이를 맞추는 데 쓴다 */
  onLayout?: () => void;
}

/** 숙소 고르기부터 결제 완료까지. 로그인과 결제는 캠핏 창에서 하고, 고른 것은 모두 여기에 두어 창을 닫거나 뒤로 가도 남는다 */
export function PlaceBooking({ source, checkout, onLayout }: Props) {
  const [placeId, setPlaceId] = useState<string | null>(null);
  const [dates, setDates] = useState(NO_DATES);
  const [people, setPeople] = useState(DEFAULT_PEOPLE);
  const [editingDates, setEditingDates] = useState(false);
  const [roomId, setRoomId] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [blocked, setBlocked] = useState(false);
  const popup = useRef<CheckoutWindow | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const dateButton = useRef<HTMLButtonElement>(null);
  /** 손님이 화면을 옮겼을 때만 초점을 옮긴다. 처음 뜰 때 파트너 페이지의 초점을 뺏지 않는다 */
  const focusNext = useRef<'title' | 'dates' | null>(null);

  const list = useLoad('places', source.places);
  // 숙소가 한 곳이면 목록을 건너뛴다
  const only = list.status === 'ready' && list.data.length === 1;
  const current = placeId ?? (only ? list.data[0]!.id : null);
  const detail = useLoad(current, () => source.place(current!));
  const { checkIn, checkOut } = dates;
  const stay = useLoad(current && checkIn && checkOut ? `${current} ${checkIn} ${checkOut} ${Object.values(people)}` : null, () => source.stay(current!, checkIn!, checkOut!, people));

  const stayData = stay.status === 'ready' ? stay.data : null;
  const room = detail.status === 'ready' ? detail.data.rooms.find(({ id }) => id === roomId) : undefined;
  const total = stayData && room ? totalOf(stayData, room.id) : null;
  const screen = attempt?.shown ? (attempt.paid ? 'paid' : 'paying') : current === null ? 'list' : confirming && total !== null ? 'confirm' : 'stay';

  useLayoutEffect(() => onLayout?.());
  useEffect(() => () => popup.current?.stop(), []);
  useEffect(() => {
    const target = focusNext.current === 'dates' ? dateButton.current : focusNext.current === 'title' ? title.current : null;
    focusNext.current = null;
    target?.focus();
  }, [screen, current, checkOut]);

  const openPlace = (id: string | null) => {
    focusNext.current = 'title';
    setPlaceId(id);
    setRoomId(null);
    setEditingDates(false);
  };
  const changeDates = (next: StayDates) => {
    setDates(next);
    setRoomId(null);
    setEditingDates(!next.checkOut);
    if (next.checkOut) focusNext.current = 'dates';
  };
  const goConfirm = (on: boolean) => {
    focusNext.current = 'title';
    setBlocked(false);
    setConfirming(on);
  };
  const pay = (choice: Choice) => {
    const update = (next: Partial<Attempt>) => setAttempt((now) => now && { ...now, ...next });
    focusNext.current = 'title';
    // 같은 것을 결제하던 창이 열려 있으면 그 창으로 간다. 새로 열면 하던 결제가 끊긴다
    if (attempt && !attempt.closed && sameChoice(attempt.choice, choice)) {
      popup.current?.focus();
      update({ shown: true });
      return;
    }
    const opened = checkout.open(
      {
        campId: choice.place.id,
        zoneId: choice.room.id,
        checkIn: choice.stay.checkIn,
        checkOut: choice.stay.checkOut,
        adults: String(choice.people.adults),
        teens: String(choice.people.teens),
        children: String(choice.people.children),
      },
      {
        paid: (paid) => {
          focusNext.current = 'title';
          update({ paid, shown: true });
        },
        closed: () => update({ closed: true }),
      },
    );
    setBlocked(!opened);
    if (opened) {
      // 새 창이 열렸으니 앞선 시도의 결과는 더 듣지 않는다
      popup.current?.stop();
      popup.current = opened;
      setAttempt({ choice, closed: false, paid: null, shown: true });
    } else {
      // 창이 막혔으면 앞선 시도와 «이미 결제했을 수 있다»는 안내를 그대로 둔다
      update({ shown: false });
    }
  };
  const restart = () => {
    focusNext.current = 'title';
    setAttempt(null);
    setPlaceId(null);
    setDates(NO_DATES);
    setPeople(DEFAULT_PEOPLE);
    setEditingDates(false);
    setRoomId(null);
    setConfirming(false);
  };

  const header = (text: string, back?: { label: string; go: () => void }) => (
    <header className="cf-step">
      {back && (
        <button type="button" className="cf-link" onClick={back.go}>
          ‹ {back.label}
        </button>
      )}
      <h2 ref={title} tabIndex={-1}>{text}</h2>
    </header>
  );
  const failed = (retry: () => void) => <StateMessage text="불러오지 못했어요" actionLabel="다시 시도" onAction={retry} />;

  if (attempt?.shown) {
    const { choice, closed, paid } = attempt;
    if (paid) {
      return (
        <div className="cf-flow">
          {header('결제 완료')}
          <PaidStep choice={choice} {...paid} onRestart={restart} />
        </div>
      );
    }
    return (
      <div className="cf-flow">
        {header('캠핏에서 결제', {
          label: '예약 확인',
          go: () => {
            focusNext.current = 'title';
            setAttempt({ ...attempt, shown: false });
          },
        })}
        <PayingStep choice={choice} closed={closed} bookingsLink={checkout.bookingsLink} onRetry={() => pay(choice)} />
      </div>
    );
  }

  if (screen === 'list') {
    return (
      <div className="cf-flow">
        {header('숙소 선택')}
        {list.status === 'ready' ? <PlaceList places={list.data} onSelect={openPlace} /> : list.status === 'failed' ? failed(list.retry) : <Skeleton />}
      </div>
    );
  }

  if (screen === 'confirm' && detail.status === 'ready' && stayData && room && total !== null) {
    const choice = { place: detail.data.place, room, stay: stayData, people, total };
    return (
      <div className="cf-flow">
        {header('예약 확인', { label: '객실 선택', go: () => goConfirm(false) })}
        <ConfirmStep choice={choice} unsure={attempt !== null} blocked={blocked} bookingsLink={checkout.bookingsLink} onPay={() => pay(choice)} />
      </div>
    );
  }

  const back = only ? undefined : { label: '숙소 목록', go: () => openPlace(null) };
  if (detail.status !== 'ready') {
    return (
      <div className="cf-flow">
        {header('날짜와 객실 선택', back)}
        {detail.status === 'failed' ? failed(detail.retry) : <Skeleton />}
      </div>
    );
  }

  const { place, rooms } = detail.data;
  const rejected = stay.status === 'failed' && stay.error instanceof StayRejected;
  const soldOut = stayData !== null && rooms.length > 0 && rooms.every(({ id }) => totalOf(stayData, id) === null);
  return (
    <div className="cf-flow">
      {header('날짜와 객실 선택', back)}
      <div className="cf-stay">
        <div className="cf-place">
          <span className="cf-media"><Picture src={place.imageUrl} /></span>
          <PlaceText place={place} />
          <a className="cf-link" href={place.link} target="_blank" rel="noopener noreferrer">
            캠핏에서 자세히 보기
          </a>
        </div>
        <section aria-label="날짜와 인원">
          {checkIn && checkOut && !editingDates ? (
            <div className="cf-card cf-dates">
              <span>
                <strong>
                  {shortDate(checkIn)} – {shortDate(checkOut)}
                </strong>
                <span className="cf-sub">{nightsBetween(checkIn, checkOut)}박</span>
              </span>
              <button ref={dateButton} type="button" className="cf-button cf-button--line" onClick={() => setEditingDates(true)}>
                날짜 바꾸기
              </button>
            </div>
          ) : (
            <>
              <p className="cf-hint" role="status">
                {checkIn && !checkOut ? `${shortDate(checkIn)} 입실. 퇴실일을 골라 주세요` : '입실일을 골라 주세요'}
              </p>
              <StayCalendar {...dates} today={koreanToday()} autoFocus={editingDates && checkOut !== null} onChange={changeDates} />
            </>
          )}
          <h3>인원</h3>
          <PeoplePicker people={people} onChange={setPeople} />
        </section>
      </div>

      <section className="cf-flow__part" aria-label="객실 선택">
        <h3>객실</h3>
        {stay.status === 'idle' && <p className="cf-sub">날짜를 고르면 예약할 수 있는 객실과 총액이 보여요</p>}
        {stayData && !soldOut && <p className="cf-sub">총액은 고른 인원의 요금이에요</p>}
        {soldOut && <StateMessage text="이 날짜와 인원으로 예약할 수 있는 객실이 없어요. 날짜나 인원을 바꿔 보세요" />}
        {rejected && <StateMessage text="이 날짜로는 조회할 수 없어요. 날짜를 바꿔 보세요" />}
        {stay.status === 'failed' && !rejected && <StateMessage text="객실 요금을 불러오지 못했어요" actionLabel="다시 시도" onAction={stay.retry} />}
        <RoomList
          rooms={rooms}
          status={stay.status}
          stay={stayData}
          selected={roomId}
          onSelect={setRoomId}
        />
      </section>

      {stayData && !soldOut && rooms.length > 0 && (
        <div className="cf-login">
          <p>{room && total !== null ? <>{room.name}, {stayData.nights}박 <strong>{won(total)}</strong></> : '객실을 골라 주세요'}</p>
          <button type="button" className="cf-button" disabled={total === null} onClick={() => goConfirm(true)}>
            다음
          </button>
        </div>
      )}
    </div>
  );
}
