import type { Banner, Booking, Coupon, Exhibition, Order, People, Place, PlaceDetail, PlaceRoom, Quote, Stay } from '../components';
import { addDays, nightsBetween, weekdayOf } from '../components/format';

/*
 * 데모와 가이드에 쓰는 값. 2026-12-31 에 캠핏에서 옮겨 적었고 저절로 바뀌지 않는다.
 * 배너와 기획전은 캠핏에 등록된 그대로다. 숙소 예약과 예약 내역의 숙소 이름, 소개, 객실, 요금은 지어낸 것이다. 사진은 캠핏에 등록된 것을 쓴다.
 * 쿠폰은 할인액과 조건만 실제 값이고 이름은 새로 지었다
 */
const S3 = 'https://campingagains3.s3.ap-northeast-2.amazonaws.com';

export const exhibitions: Exhibition[] = [
  { code: 'E472', title: '🏡 독채펜션', brief: '함께하는 순간을 더 특별하게, 독채 스테이 🏡', imageUrl: `${S3}/3_1125x562_f9211df13a.png`, link: 'https://camfit.co.kr/camp/exhibition?type=curation&exhibitionCode=E472' },
  { code: 'E478', title: '♨️ 새해맞이 스테이사우나', brief: '묵은 피로는 잊고, 따뜻하게 머무는 스테이사우나 🧖', imageUrl: `${S3}/_75db5ba6ea.png`, link: 'https://camfit.co.kr/camp/exhibition?type=additional&exhibitionCode=E478' },
  { code: 'E43', title: '오션뷰 캠핑장', brief: '탁 트인 바다에서 즐기는 캠핑! 오션뷰 캠핑장!', imageUrl: `${S3}/_690793b262.png`, link: 'https://camfit.co.kr/camp/exhibition?type=sub&exhibitionCode=E43' },
  { code: 'E129', title: '키즈캠핑장', brief: '놀거리 가득한 키즈 캠핑장!', imageUrl: `${S3}/B_5b38a96cd5.png`, link: 'https://camfit.co.kr/camp/exhibition?type=curation&exhibitionCode=E129' },
  { code: 'E458', title: '썰매캠핑 🛷', brief: '씽씽 달리는 겨울의 즐거움! 썰매장 캠핑장🚀', imageUrl: `${S3}/1125_562_6c6d7e1dd1.png`, link: 'https://camfit.co.kr/camp/exhibition?type=main&exhibitionCode=E458' },
  { code: 'E42', title: '개별 화장실/샤워실', brief: '프라이버시를 지켜주는 개별 샤워실/화장실 캠핑장', imageUrl: `${S3}/_44f4875858.png`, link: 'https://camfit.co.kr/camp/exhibition?type=sub&exhibitionCode=E42' },
];
export const banners: Banner[] = [
  { id: 'b1', alt: '취소 수수료, 이제 걱정 끝! 예기치 못한 상황에도 든든하게', imageUrl: `${S3}/_540486ab85.png`, link: 'https://camfit.co.kr/landing/6a62f670e2e83a001da11975' },
  { id: 'b2', alt: '이번 겨울 목표는 스키 배우기', imageUrl: `${S3}/ski_home_1029x720_032ac8a8f7.png`, link: 'https://camfit.co.kr/experience?theme=6ae1933efec2bb1e862fc00e' },
  { id: 'b3', alt: '프리다이빙 체험', imageUrl: `${S3}/diving_home_1029x720_ed3f635a04.png`, link: 'https://camfit.co.kr/experience?theme=6af12b04dc4a9fa2f5dbbf5e' },
  { id: 'b4', alt: '요트 체험', imageUrl: `${S3}/yacht_home_1029x720_4003c6bc39.png`, link: 'https://camfit.co.kr/experience?theme=6af12ac375176182cec0477c' },
];
export const bookings: Booking[] = [
  { id: 'r1', placeName: '별무리고개 글램핑', roomName: '숲속동 3호', imageUrl: `${S3}/20260619_dcf25cd897.png`, checkIn: '2027-01-15', checkOut: '2027-01-17', price: 340000, status: 'upcoming', link: 'https://camfit.co.kr' },
  { id: 'r2', placeName: '느린솔숲 캠핑장&카라반', roomName: '카라반 2호', imageUrl: `${S3}/_b86fc4101d.jpg`, checkIn: '2026-11-07', checkOut: '2026-11-08', price: 170000, status: 'done', link: 'https://camfit.co.kr' },
  { id: 'r3', placeName: '여울목언덕 스테이', roomName: '독채 온돌방', imageUrl: `${S3}/1_17e2209cf1.jpg`, checkIn: '2026-10-30', checkOut: '2026-11-01', price: 480000, status: 'cancelled', link: 'https://camfit.co.kr' },
];
export const coupons: Coupon[] = [
  { id: 'c1', name: '숙박 할인 쿠폰', discount: { kind: 'price', value: 20000 }, minPrice: 70000, expiresOn: '2027-01-31' },
  { id: 'c2', name: '숙박 할인 쿠폰', discount: { kind: 'price', value: 10000 }, minPrice: 30000, expiresOn: '2027-01-31' },
  { id: 'c3', name: '숙박 5% 할인 쿠폰', discount: { kind: 'percent', value: 5, max: null }, minPrice: 30000, expiresOn: '2027-12-31' },
];

interface SampleRoom extends PlaceRoom {
  /** 평일 1박 요금. 금요일과 토요일 밤은 weekend */
  weekday: number;
  weekend: number;
  /** 늘 예약할 수 없는 객실 */
  full?: boolean;
}
const room = (id: string, name: string, image: string, base: number, max: number, weekday: number, weekend: number, full = false): SampleRoom => ({
  id, name, imageUrl: `${S3}/${image}`, people: { base, max }, checkIn: '15:00', checkOut: '11:00', priceFrom: weekday, weekday, weekend, full,
});
const place = (id: string, name: string, region: string, brief: string, image: string, rooms: SampleRoom[]) => ({
  place: { id, name, region, brief, imageUrl: `${S3}/${image}`, priceFrom: Math.min(...rooms.map((r) => r.weekday)), link: 'https://camfit.co.kr' },
  rooms,
});
const PLACES: { place: Place; rooms: SampleRoom[] }[] = [
  place('p1', '별무리고개 글램핑', '강원 홍천군', '언덕 위 글램핑 동에서 밤하늘을 볼 수 있어요', '20260612_174459_516ad019fd.jpg', [
    room('p1-1', '숲속동 3호', '20260612_174545_2ab30d342d.jpg', 2, 4, 140000, 170000),
    room('p1-2', '별빛동 1호', '20260612_174459_516ad019fd.jpg', 2, 4, 150000, 190000, true),
    room('p1-3', '언덕동 2호', '20260612_174541_866e7f85a6.jpg', 4, 6, 180000, 230000),
  ]),
  place('p2', '느린솔숲 캠핑장&카라반', '충북 단양군', '소나무 그늘 아래에서 천천히 쉬어 가는 곳이에요', '_b86fc4101d.jpg', [
    room('p2-1', '카라반 2호', '20260612_174541_866e7f85a6.jpg', 2, 4, 120000, 170000),
    room('p2-2', '솔숲 텐트동', '20260612_174545_2ab30d342d.jpg', 2, 2, 90000, 120000, true),
  ]),
  place('p3', '여울목언덕 스테이', '경기 가평군', '볕이 잘 드는 독채에서 하루를 보내요', '4_2_1cc8716e56.jpg', [
    room('p3-1', '독채 온돌방', '4_2_1cc8716e56.jpg', 4, 8, 210000, 270000),
  ]),
];
export const places: Place[] = PLACES.map((p) => p.place);
export const placeDetail = (id: string): PlaceDetail | null => {
  const found = PLACES.find((p) => p.place.id === id);
  if (!found) return null;
  return { place: found.place, rooms: found.rooms.map(({ weekday, weekend, full, ...shown }) => shown) };
};
const EXTRA_PERSON = 20000;
const extraOf = ({ people }: SampleRoom, nights: number, guests?: People): number =>
  guests ? Math.max(0, guests.adults + guests.teens + guests.children - people.base) * EXTRA_PERSON * nights : 0;
/** 하룻밤씩 요금을 더하고, 기준 인원을 넘은 만큼 더 받는다. 없는 숙소면 null */
export const stayOf = (id: string, checkIn: string, checkOut: string, guests?: People): Stay | null => {
  const found = PLACES.find((p) => p.place.id === id);
  if (!found) return null;
  const nights = nightsBetween(checkIn, checkOut);
  const total = (r: SampleRoom) =>
    Array.from({ length: nights }, (_, i) => (weekdayOf(addDays(checkIn, i)) >= 5 ? r.weekend : r.weekday)).reduce((sum, price) => sum + price, extraOf(r, nights, guests));
  return { checkIn, checkOut, nights, rooms: found.rooms.map((r) => ({ id: r.id, available: !r.full, totalPrice: r.full ? null : total(r) })) };
};
/** 결제 화면에 보일 값. 예약할 수 없으면 null */
export const quoteOf = (order: Order): Quote | null => {
  const room = PLACES.find((p) => p.place.id === order.campId)?.rooms.find((r) => r.id === order.zoneId);
  const stay = stayOf(order.campId, order.checkIn, order.checkOut, order);
  const total = stay?.rooms.find((r) => r.id === order.zoneId)?.totalPrice;
  if (!room || !stay || !total) return null;
  const extra = extraOf(room, stay.nights, order);
  return {
    customer: { name: '김예시', contact: '01000000000' },
    price: { room: total - extra, extra, total },
    refund: {
      rules: [
        { label: '이용 7일 전까지', percent: 100 },
        { label: '이용 3일 전까지', percent: 50 },
        { label: '이용 2일 전부터', percent: 0 },
      ],
      notice: '예시 규정이에요. 실제 규정은 숙소마다 달라요',
    },
    policies: [
      { title: '입실과 퇴실', content: '입실은 오후 3시부터, 퇴실은 오전 11시까지예요.\n늦게 도착하면 숙소에 미리 알려 주세요.' },
      { title: '이용 안내', content: '밤 10시부터는 조용히 해 주세요.\n객실 안에서는 불을 피울 수 없어요.' },
    ],
    payment: { provider: 'TOSS', variantKey: 'DEFAULT' },
  };
};
