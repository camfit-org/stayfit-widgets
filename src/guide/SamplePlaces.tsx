import { useEffect, useMemo, useRef, useState } from 'react';
import { PlaceBooking, cancelled, type Checkout, type PlaceSource } from '../components';
import { placeDetail, places, quoteOf, stayOf } from './samples';

const found = async <T,>(value: T | null): Promise<T> => {
  if (value === null) throw new Error('없는 숙소입니다');
  return value;
};
interface Asking {
  title: string;
  text: string;
  yes: string;
  onYes: () => void;
  onNo: () => void;
}

/** 숙소 예약 미리보기. 캠핏 로그인 창과 결제사 화면 대신 예시 창을 띄운다. 가이드에서만 쓰고 위젯에는 넣지 않는다 */
export function SamplePlaces({ count = places.length }: { count?: number }) {
  const [asking, setAsking] = useState<Asking | null>(null);
  const loggedIn = useRef(false);
  const source = useMemo<PlaceSource>(
    () => ({
      places: async () => places.slice(0, count),
      place: (id) => found(placeDetail(id)),
      stay: (id, checkIn, checkOut, people) => found(stayOf(id, checkIn, checkOut, people)),
    }),
    [count],
  );
  const checkout = useMemo<Checkout>(
    () => ({
      login: (done) => {
        if (loggedIn.current) done();
        else {
          setAsking({
            title: '캠핏 로그인 창 예시',
            text: '실제로는 캠핏 로그인 화면이 작은 창으로 열립니다.',
            yes: '로그인한 것으로 하기',
            onYes: () => {
              loggedIn.current = true;
              done();
            },
            onNo: () => {},
          });
        }
        return true;
      },
      quote: (order) => found(quoteOf(order)),
      create: async ({ total }) => ({ bookingId: 'sample', paymentId: 'sample', amount: total, orderName: '예시 예약', expiresAt: '', done: false }),
      confirm: async ({ amount }) => ({ price: amount }),
      cancel: async () => {},
      status: async ({ amount }) => ({ status: 'pending', price: amount }),
      payable: true,
      newTab: false,
      renderMethods: async (element) => {
        const text = document.createElement('p');
        text.className = 'cf-sub g-methods';
        text.textContent = '실제로는 이 자리에 토스페이먼츠 결제 수단이 나옵니다.';
        element.replaceChildren(text);
        return {
          request: () =>
            new Promise((resolve, reject) => {
              setAsking({
                title: '결제 화면 예시',
                text: '실제로 결제하지 않습니다. 실제로는 토스페이먼츠 결제 화면이 PC에서는 위젯 자리에, 모바일에서는 새 탭에 열립니다.',
                yes: '결제한 것으로 하기',
                onYes: () => resolve('sample'),
                onNo: () => reject(cancelled()),
              });
            }),
          remove: () => element.replaceChildren(),
        };
      },
      openTab: () => null,
      watchTab: () => null,
      save: () => {},
      resume: () => null,
      bookingLink: () => 'https://camfit.co.kr',
      bookingsLink: 'https://camfit.co.kr',
    }),
    [],
  );
  const answer = (on: () => void) => {
    setAsking(null);
    on();
  };
  return (
    <>
      <PlaceBooking source={source} checkout={checkout} />
      {asking && <SampleWindow {...asking} onYes={() => answer(asking.onYes)} onNo={() => answer(asking.onNo)} />}
    </>
  );
}

function SampleWindow({ title, text, yes, onYes, onNo }: Asking) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);
  return (
    <dialog ref={dialog} className="g-window" aria-label={title} onCancel={onNo}>
      <div>
        <strong>{title}</strong>
        <p>{text}</p>
        <button type="button" className="cf-button" autoFocus onClick={onYes}>{yes}</button>
        <button type="button" className="cf-button cf-button--line" onClick={onNo}>닫기</button>
      </div>
    </dialog>
  );
}
