import { useEffect, useMemo, useRef, useState } from 'react';
import { PlaceBooking, type Checkout, type CheckoutEvents, type CheckoutRequest, type PlaceSource } from '../components';
import { won } from '../components/format';
import { SAMPLE_COUPON, placeDetail, places, stayOf } from './samples';

const found = async <T,>(value: T | null): Promise<T> => {
  if (value === null) throw new Error('없는 숙소입니다');
  return value;
};

/** 숙소 예약 미리보기. 캠핏 창 대신 화면 안에 예시 창을 띄운다. 가이드에서만 쓰고 위젯에는 넣지 않는다 */
export function SamplePlaces({ count = places.length }: { count?: number }) {
  const [opened, setOpened] = useState<{ request: CheckoutRequest; on: CheckoutEvents } | null>(null);
  const source = useMemo<PlaceSource>(
    () => ({
      places: async () => places.slice(0, count),
      place: (id) => found(placeDetail(id)),
      stay: (id, checkIn, checkOut) => found(stayOf(id, checkIn, checkOut)),
    }),
    [count],
  );
  const checkout = useMemo<Checkout>(
    () => ({
      bookingsLink: 'https://camfit.co.kr',
      open: (request, on) => {
        const mine = { request, on };
        setOpened(mine);
        return { stop: () => setOpened((now) => (now === mine ? null : now)), focus: () => {} };
      },
    }),
    [],
  );
  return (
    <>
      <PlaceBooking source={source} checkout={checkout} />
      {opened && (
        <SampleWindow
          request={opened.request}
          onPaid={(price) => {
            setOpened(null);
            opened.on.paid({ price, link: 'https://camfit.co.kr' });
          }}
          onClose={() => {
            setOpened(null);
            opened.on.closed();
          }}
        />
      )}
    </>
  );
}

function SampleWindow({ request, onPaid, onClose }: { request: CheckoutRequest; onPaid: (price: number) => void; onClose: () => void }) {
  const [loggedIn, setLoggedIn] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);
  const total = stayOf(request.campId, request.checkIn, request.checkOut)?.rooms.find(({ id }) => id === request.zoneId)?.totalPrice ?? 0;
  return (
    <dialog ref={dialog} className="g-window" aria-label="캠핏 창 예시" onCancel={onClose}>
      <div>
        <strong>캠핏 창 예시</strong>
        <p>실제 로그인도 결제도 하지 않습니다. 실제로는 이 자리에 캠핏의 로그인과 결제 화면이 새 창으로 열립니다.</p>
        {loggedIn && <p>총액 {won(total)}에서 예시 쿠폰 {won(SAMPLE_COUPON)}을 뺀 금액입니다.</p>}
        {loggedIn ? (
          <button key="pay" type="button" className="cf-button" autoFocus onClick={() => onPaid(total - SAMPLE_COUPON)}>{won(total - SAMPLE_COUPON)} 결제한 것으로 하기</button>
        ) : (
          <button key="login" type="button" className="cf-button" autoFocus onClick={() => setLoggedIn(true)}>로그인한 것으로 하기</button>
        )}
        <button type="button" className="cf-button cf-button--line" onClick={onClose}>결제하지 않고 창 닫기</button>
      </div>
    </dialog>
  );
}
