import type { People } from './PeoplePicker';
import type { Place } from './PlaceList';
import type { PlaceRoom, Stay } from './RoomList';

/** 서버나 결제사가 거절했다. message 는 고객에게 그대로 보여도 되는 말이다 */
export class Refused extends Error {
  constructor(
    readonly code: string,
    message = '',
    readonly status = 0,
  ) {
    super(message);
  }
}
export class LoginRequired extends Refused {
  constructor() {
    super('WIDGET_LOGIN_REQUIRED', '로그인하면 이어서 예약할 수 있어요');
  }
}

/** 고른 것. 결제 화면부터는 그때의 값을 그대로 쓴다 */
export interface Choice {
  place: Place;
  room: PlaceRoom;
  stay: Pick<Stay, 'checkIn' | 'checkOut' | 'nights'>;
  people: People;
}
export interface Customer {
  name: string;
  contact: string;
  request: string;
}
export interface Order extends People {
  campId: string;
  zoneId: string;
  checkIn: string;
  checkOut: string;
}
export interface NewBooking extends Order, Customer {
  total: number;
  agreed: true;
}
export interface Quote {
  customer: { name: string | null; contact: string | null };
  price: { room: number; extra: number; total: number };
  refund: { rules: { label: string; percent: number }[]; notice: string | null };
  policies: { title: string; content: string }[];
  payment: { provider: 'TOSS'; variantKey: string };
}
interface Unpaid {
  bookingId: string;
  paymentId: string;
  amount: number;
  orderName: string;
  /** ISO */
  expiresAt: string;
}
/** done 이면 0원이라 결제 없이 끝났다. 그때는 paymentId 와 expiresAt 이 없다 */
export type Created = (Unpaid & { done: false }) | (Omit<Unpaid, 'paymentId' | 'expiresAt'> & { paymentId: null; expiresAt: null; done: true });
export interface BookingStatus {
  status: 'pending' | 'paid' | 'cancelled';
  price: number;
}

/** 결제하는 데 필요한 값 */
export interface PayOrder extends Unpaid {
  variantKey: string;
  customerName: string;
  /** 결제사 인증을 마치면 받는다. 이 값으로 승인한다 */
  paymentKey?: string;
  /** 서버도 승인됐는지 모른다. 다시 승인하거나 취소하지 않고 상태만 묻는다 */
  unknown?: boolean;
}
/** 진행 중인 결제. 화면이 새로 켜져도 이어 갈 수 있게 고른 것까지 담는다 */
export interface Payment extends PayOrder {
  choice: Choice;
  customer: Customer;
  newTab: boolean;
}

export interface PayMethods {
  /** 결제사 화면으로 간다. 이 화면에 남은 채 인증을 마쳤을 때만 paymentKey 를 돌려준다 */
  request: (order: PayOrder) => Promise<string>;
  remove: () => void;
}
export interface PayTab {
  send: (payment: Payment) => void;
  close: () => void;
  /** 결제를 확인했다고 탭에 알린다. 탭이 나중에 물어도 답한다 */
  done: () => void;
  /** 탭은 두고 소식만 그만 듣는다 */
  stop: () => void;
}
/** 결제 탭의 소식. 믿지 않고 서버에 다시 물을 때만 쓴다 */
export interface TabNews {
  paymentId?: string;
  message?: string;
  paymentKey?: string;
  unknown?: boolean;
}

/** 로그인과 결제를 맡는 쪽. 위젯은 캠핏 API 와 토스페이먼츠, 가이드는 예시를 넣는다 */
export interface Checkout {
  /** 로그인했으면 바로 done 을 부른다. 아니면 로그인 창을 연다. 창이 막혔으면 false. 누르는 처리 안에서 불러야 한다 */
  login: (done: () => void) => boolean;
  quote: (order: Order) => Promise<Quote>;
  create: (booking: NewBooking, idempotencyKey: string) => Promise<Created>;
  confirm: (order: PayOrder) => Promise<{ price: number }>;
  cancel: (order: PayOrder) => Promise<unknown>;
  status: (order: PayOrder) => Promise<BookingStatus>;
  /** 결제할 준비가 됐는지. 클라이언트 키가 없으면 false */
  payable: boolean;
  /** 결제 수단을 새 탭에서 고르는지. 모바일은 iframe 안에서 결제할 수 없다 */
  newTab: boolean;
  renderMethods: (element: HTMLElement, amount: number, variantKey: string) => Promise<PayMethods>;
  /** 막혔으면 null. 누르는 처리 안에서 불러야 한다 */
  openTab: (onNews: (news: TabNews) => void) => PayTab | null;
  /** 화면이 새로 켜진 뒤, 전에 연 결제 탭의 소식을 다시 듣는다 */
  watchTab: (onNews: (news: TabNews) => void) => PayTab | null;
  /** 예약을 만들기 전에 사람인지 확인하는 칸을 건다. 고객이 직접 확인해야 하는 동안 onAsk(true) */
  guard?: (element: HTMLElement, onAsk: (asking: boolean) => void) => () => void;
  save: (payment: Payment | null) => void;
  /** 결제사에 다녀왔거나 페이지를 새로 고쳤으면 하던 결제를 돌려준다 */
  resume: () => { payment: Payment; problem: Refused | null } | null;
  bookingLink: (bookingId: string) => string;
  bookingsLink: string;
}

export const cancelled = (message?: string): Refused => new Refused('CANCELLED', message || '결제를 마치지 않았어요. 다시 결제할 수 있어요');
