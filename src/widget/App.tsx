import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { BannerCarousel, BookingList, CouponList, ExhibitionList, LoginPrompt, LoginRequired, PlaceBooking, Skeleton, StateMessage, type Banner, type Booking, type Checkout, type Coupon, type Exhibition, type PlaceSource } from '../components';
import { isToWidget, type FromWidget, type ToWidget } from '../protocol';
import { themeVars } from '../theme';
import { SessionExpired, load, loadPlace, loadPlaces, loadStay } from './api';
import { PAYMENT_KEY, createCheckout } from './checkout';
import { openLogin, saveToken, savedToken } from './login';
import { LOGIN_TEXT } from './text';

type Start = Extract<ToWidget, { kind: 'start' }>;
type View =
  | { kind: 'loading' }
  | { kind: 'error' }
  | { kind: 'exhibitions'; items: Exhibition[] }
  | { kind: 'banners'; items: Banner[] }
  | { kind: 'places'; checkout: Checkout }
  | { kind: 'bookings'; items: Booking[] }
  | { kind: 'coupons'; items: Coupon[] }
  | { kind: 'login'; popupBlocked?: boolean };

const forUser = (widget: Start['widget']): widget is keyof typeof LOGIN_TEXT => widget in LOGIN_TEXT;

/** 숙소 예약은 여러 번 나눠 읽어 PlaceBooking 이 직접 부른다 */
async function read({ widget, clientId, session }: Start & { widget: Exclude<Start['widget'], 'places'> }): Promise<View> {
  if (widget === 'exhibitions') return { kind: widget, items: (await load(widget, session)).exhibitions };
  if (widget === 'banners') return { kind: widget, items: (await load(widget, session)).banners };
  const token = savedToken(clientId);
  if (!token) return { kind: 'login' };
  if (widget === 'bookings') return { kind: widget, items: (await load(widget, session, token)).bookings };
  return { kind: widget, items: (await load(widget, session, token)).coupons };
}

// 받는 쪽 주소를 아직 모르는 때도 보낸다. 비밀값은 싣지 않는다
const tell = (message: FromWidget) => window.parent.postMessage(message, '*');
/** 결제사 화면이 다 보이는 높이. 그 화면으로 바뀐 동안에는 높이를 알릴 수 없다 */
const PAY_HEIGHT = 720;
const RENEW_WAIT_MS = 10_000;

export function App() {
  const root = useRef<HTMLDivElement>(null);
  const leaving = useRef(false);
  const [vars, setVars] = useState<Record<string, string>>({});
  const [view, setView] = useState<View>({ kind: 'loading' });
  const renewed = useRef(false);
  const started = useRef<Start | null>(null);
  const stopLogin = useRef<(() => void) | null>(null);
  /** 새 세션을 기다리는 숙소 예약 호출. 세션이 끝나도 고르던 화면은 그대로 둔다 */
  const renewal = useRef<{ promise: Promise<void>; resolve: () => void; reject: (error: Error) => void } | null>(null);

  // 화면 밖의 iframe 은 브라우저가 그리기를 미뤄 ResizeObserver 가 늦는다. 내용이 바뀌면 바로 높이를 알린다
  const tellHeight = useCallback(() => {
    if (root.current) tell({ source: 'camfit-widget', kind: 'height', height: leaving.current ? PAY_HEIGHT : root.current.offsetHeight });
  }, []);

  const { placeSource, openCheckout } = useMemo(() => {
    const renew = (): Promise<void> => {
      let waiting = renewal.current;
      if (!waiting) {
        let resolve = () => {};
        let reject: (error: Error) => void = () => {};
        const promise = new Promise<void>((ok, no) => {
          resolve = ok;
          reject = no;
        });
        const mine = { promise, resolve, reject };
        waiting = mine;
        renewal.current = mine;
        // SDK 가 답하지 않으면 끝없이 기다리지 않는다
        setTimeout(() => {
          if (renewal.current !== mine) return;
          renewal.current = null;
          reject(new SessionExpired());
        }, RENEW_WAIT_MS);
        tell({ source: 'camfit-widget', kind: 'session-expired' });
      }
      return waiting.promise;
    };
    // 세션이 끝났으면 한 번만 새로 받아 같은 것을 다시 읽는다
    const withSession = async <T,>(call: (session: string) => Promise<T>): Promise<T> => {
      const session = started.current!.session;
      try {
        return await call(session);
      } catch (error) {
        if (!(error instanceof SessionExpired)) throw error;
        if (started.current!.session === session) await renew();
        return call(started.current!.session);
      }
    };
    const placeSource: PlaceSource = {
      places: () => withSession(loadPlaces),
      place: (id) => withSession((session) => loadPlace(session, id)),
      stay: (id, checkIn, checkOut, people) => withSession((session) => loadStay(session, id, checkIn, checkOut, people)),
    };
    let checkout: Checkout | null = null;
    // 숙소 예약을 그릴 때 한 번만 만든다. 실패해도 다른 위젯에는 영향이 없다
    const openCheckout = (): Checkout => (checkout ??= createCheckout({
      start: () => started.current!,
      withSession,
      renew,
      onLeave: (on) => {
        leaving.current = on;
        tellHeight();
        if (on) root.current?.scrollIntoView?.({ block: 'start' });
      },
    }));
    return { placeSource, openCheckout };
  }, [tellHeight]);

  const run = useCallback(async (start: Start) => {
    started.current = start;
    renewal.current?.resolve();
    renewal.current = null;
    setVars(themeVars(start.theme));
    try {
      const { widget } = start;
      setView(widget === 'places' ? { kind: widget, checkout: openCheckout() } : await read({ ...start, widget }));
      renewed.current = false;
    } catch (error) {
      if (error instanceof LoginRequired) {
        saveToken(start.clientId, null);
        setView({ kind: 'login' });
        return;
      }
      // 세션이 끝났으면 한 번만 새로 받는다. 새 세션도 거절되면 멈춘다
      if (error instanceof SessionExpired && !renewed.current) {
        renewed.current = true;
        tell({ source: 'camfit-widget', kind: 'session-expired' });
      } else setView({ kind: 'error' });
    }
  }, [openCheckout]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window.parent || !isToWidget(event.data)) return;
      if (event.data.kind === 'start') void run(event.data);
      else if (renewal.current) {
        renewal.current.reject(new SessionExpired());
        renewal.current = null;
      } else setView({ kind: 'error' });
    };
    window.addEventListener('message', onMessage);
    tell({ source: 'camfit-widget', kind: 'ready' });
    return () => window.removeEventListener('message', onMessage);
  }, [run]);

  useEffect(() => {
    const observer = new ResizeObserver(tellHeight);
    observer.observe(root.current!);
    return () => observer.disconnect();
  }, [tellHeight]);
  useLayoutEffect(tellHeight, [view, tellHeight]);

  // 같은 페이지의 다른 캠핏 위젯에서 로그인하면 이 위젯도 다시 읽는다
  useEffect(() => {
    const onStorage = ({ key }: StorageEvent) => {
      // 진행 중인 결제를 저장한 것은 로그인과 상관없다
      if (key?.startsWith(PAYMENT_KEY)) return;
      if (started.current && forUser(started.current.widget)) void run(started.current);
    };
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('storage', onStorage);
      stopLogin.current?.();
    };
  }, [run]);

  const login = () => {
    const start = started.current;
    if (!start) return;
    stopLogin.current?.();
    stopLogin.current = openLogin(start.clientId, (token) => {
      saveToken(start.clientId, token);
      setView({ kind: 'loading' });
      void run(start);
    });
    setView({ kind: 'login', popupBlocked: !stopLogin.current });
  };

  const retry = () => {
    renewed.current = false;
    setView({ kind: 'loading' });
    tell({ source: 'camfit-widget', kind: 'session-expired' });
  };

  return (
    <div ref={root} className="cf-root" style={vars}>
      {view.kind === 'loading' && <Skeleton />}
      {view.kind === 'error' && <StateMessage text="불러오지 못했어요" actionLabel="다시 시도" onAction={retry} />}
      {view.kind === 'exhibitions' && <ExhibitionList exhibitions={view.items} />}
      {view.kind === 'banners' && <BannerCarousel banners={view.items} />}
      {view.kind === 'places' && <PlaceBooking source={placeSource} checkout={view.checkout} onLayout={tellHeight} />}
      {view.kind === 'bookings' && <BookingList bookings={view.items} />}
      {view.kind === 'coupons' && <CouponList coupons={view.items} />}
      {view.kind === 'login' && started.current && forUser(started.current.widget) && (
        <LoginPrompt text={view.popupBlocked ? '로그인 창이 막혔어요. 브라우저에서 팝업을 허용해 주세요' : LOGIN_TEXT[started.current.widget]} onLogin={login} />
      )}
    </div>
  );
}
