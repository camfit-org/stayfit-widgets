import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Checkout, Choice } from './checkout';
import { koreanToday, nightsBetween, shortDate, won } from './format';
import { Picture } from './Picture';
import { DEFAULT_PEOPLE, PeoplePicker, type People } from './PeoplePicker';
import { CheckoutStep, PaidStep, ProgressStep, type CheckoutForm } from './PlaceCheckout';
import { PlaceList, PlaceText, type Place, type PlaceDetail } from './PlaceList';
import { RoomList, totalOf, type Stay } from './RoomList';
import { Skeleton, StateMessage } from './States';
import { StayCalendar, type StayDates } from './StayCalendar';
import { useLoad } from './useLoad';
import { usePayment } from './usePayment';

/** 숙소 정보를 읽는 길. 위젯은 캠핏 API, 가이드는 예시 값을 넣는다 */
export interface PlaceSource {
  places: () => Promise<Place[]>;
  place: (id: string) => Promise<PlaceDetail>;
  stay: (id: string, checkIn: string, checkOut: string, people: People) => Promise<Stay>;
}

/** 서버가 그 날짜로는 조회할 수 없다고 답했다. 다시 시도해도 같으므로 날짜를 바꾸게 한다 */
export class StayRejected extends Error {}

const NO_DATES: StayDates = { checkIn: null, checkOut: null };

interface Props {
  source: PlaceSource;
  checkout: Checkout;
  /** 화면이 바뀔 때마다 부른다. 위젯이 iframe 높이를 맞추는 데 쓴다 */
  onLayout?: () => void;
}

const PROGRESS_TITLES = { tab: '새 탭에서 결제', checking: '결제 확인', unsure: '결제 확인', login: '결제 확인' };

/** 숙소 고르기부터 결제 완료까지. 고른 것과 적은 것은 모두 여기에 두어 뒤로 가거나 결제에 실패해도 남는다 */
export function PlaceBooking({ source, checkout, onLayout }: Props) {
  const flow = usePayment(checkout);
  const { state, resumed } = flow;
  const before = resumed?.choice;
  const [placeId, setPlaceId] = useState<string | null>(before?.place.id ?? null);
  const [dates, setDates] = useState<StayDates>(before?.stay ?? NO_DATES);
  const [people, setPeople] = useState(before?.people ?? DEFAULT_PEOPLE);
  const [editingDates, setEditingDates] = useState(false);
  const [roomId, setRoomId] = useState<string | null>(before?.room.id ?? null);
  /** 결제 화면으로 넘어간 뒤에만 있다 */
  const [choice, setChoice] = useState<Choice | null>(before ?? null);
  const [form, setForm] = useState<CheckoutForm | null>(resumed && { ...resumed.customer, agreed: true });
  const [login, setLogin] = useState<'open' | 'blocked' | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const dateButton = useRef<HTMLButtonElement>(null);
  /** 손님이 화면을 옮겼을 때만 초점을 옮긴다. 처음 뜰 때 파트너 페이지의 초점을 뺏지 않는다 */
  const focusNext = useRef<'title' | 'dates' | null>(resumed && 'title');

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
  const picked = detail.status === 'ready' && stayData && room && total !== null ? { place: detail.data.place, room, stay: { checkIn: stayData.checkIn, checkOut: stayData.checkOut, nights: stayData.nights }, people } : null;
  /** 로그인하는 사이 고른 것이 바뀔 수 있어, 마쳤을 때의 것으로 넘어간다 */
  const latest = useRef(picked);
  latest.current = picked;
  const screen = state.step !== 'form' ? state.step : choice ? 'checkout' : current === null ? 'list' : 'stay';
  const shown = useRef(screen);

  useLayoutEffect(() => onLayout?.());
  useEffect(() => {
    // 결제 화면으로 들고 나거나 결과로 화면이 바뀌면 새 제목을 읽게 한다
    const picking = (name: string) => name === 'list' || name === 'stay';
    if (shown.current !== screen && !(picking(screen) && picking(shown.current))) focusNext.current = 'title';
    shown.current = screen;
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
  const goCheckout = () => {
    setLogin('open');
    const opened = checkout.login(() => {
      setLogin(null);
      setChoice(latest.current);
    });
    if (!opened) setLogin('blocked');
  };
  const goRooms = (again = false) => {
    setChoice(null);
    flow.reset();
    if (!again) return;
    setRoomId(null);
    stay.retry();
  };
  const restart = () => {
    flow.reset();
    setChoice(null);
    setForm(null);
    setPlaceId(null);
    setDates(NO_DATES);
    setPeople(DEFAULT_PEOPLE);
    setEditingDates(false);
    setRoomId(null);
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

  if (state.step === 'paid') {
    return (
      <div className="cf-flow">
        {header('예약 완료')}
        <PaidStep choice={state.choice} price={state.price} link={checkout.bookingLink(state.bookingId)} onRestart={restart} />
      </div>
    );
  }
  if (state.step !== 'form') {
    return (
      <div className="cf-flow">
        {header(PROGRESS_TITLES[state.step])}
        <ProgressStep checkout={checkout} step={state.step} payment={state.payment} flow={flow} />
      </div>
    );
  }
  if (choice) {
    return (
      <div className="cf-flow">
        {header('예약자 정보와 결제', state.busy ? undefined : { label: '객실 선택', go: () => goRooms() })}
        <CheckoutStep checkout={checkout} choice={choice} form={form} onForm={setForm} flow={flow} onRooms={() => goRooms(true)} />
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
          <button type="button" className="cf-button" disabled={!picked} onClick={goCheckout}>
            다음
          </button>
          {login && (
            <p className="cf-login__note" role="status">
              {login === 'open' ? '로그인 창에서 로그인하면 결제로 넘어가요' : '로그인 창이 막혔어요. 브라우저에서 팝업을 허용하고 다시 눌러 주세요'}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
