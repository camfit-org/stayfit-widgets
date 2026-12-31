import type { Banner, Booking, Coupon, Exhibition } from '../components';

/** 데모와 가이드에 쓰는 가짜 값. 실제 숙소, 예약, 쿠폰이 아니다 */
const picture = (a: string, b: string, w = 800, h = 600) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}"><rect width="100%" height="100%" fill="${a}"/><circle cx="${w * 0.74}" cy="${h * 0.3}" r="${h * 0.1}" fill="#fff" opacity=".85"/><path d="M0 ${h * 0.72} L${w * 0.28} ${h * 0.4} L${w * 0.5} ${h * 0.66} L${w * 0.72} ${h * 0.46} L${w} ${h * 0.74} V${h} H0Z" fill="${b}"/></svg>`,
  )}`;

export const exhibitions: Exhibition[] = [
  { code: 'S1', title: '겨울 바다가 보이는 숙소', brief: '창밖으로 바다가 보이는 곳', imageUrl: picture('#a9bccb', '#4c6577'), link: 'https://camfit.co.kr' },
  { code: 'S2', title: '아이와 함께 가기 좋은 곳', brief: '마당이 넓은 숙소', imageUrl: picture('#d8c9ae', '#7a6a4b'), link: 'https://camfit.co.kr' },
  { code: 'S3', title: '둘이서 조용히', brief: '2인 전용 객실', imageUrl: picture('#c3b8c9', '#5d5168'), link: 'https://camfit.co.kr' },
];
export const banners: Banner[] = [
  { id: 'b1', alt: '겨울 숙소 모음', imageUrl: picture('#b9c8c0', '#46594f', 1000, 400), link: 'https://camfit.co.kr' },
  { id: 'b2', alt: '평일 숙소 모음', imageUrl: picture('#d3bfb2', '#7c5846', 1000, 400), link: 'https://camfit.co.kr' },
];
export const bookings: Booking[] = [
  { id: 'r1', placeName: '예시 펜션', roomName: '바다동 201호', imageUrl: picture('#a9bccb', '#4c6577'), checkIn: '2027-01-15', checkOut: '2027-01-17', price: 320000, status: 'upcoming', link: 'https://camfit.co.kr' },
  { id: 'r2', placeName: '예시 글램핑', roomName: '숲 3호', imageUrl: picture('#b9c8c0', '#46594f'), checkIn: '2026-11-07', checkOut: '2026-11-08', price: 140000, status: 'done', link: 'https://camfit.co.kr' },
  { id: 'r3', placeName: '이름이 아주 길어서 두 줄로 넘어가는 예시 숙소', roomName: '별채', imageUrl: null, checkIn: '2026-10-30', checkOut: '2026-11-01', price: 1280000, status: 'cancelled', link: 'https://camfit.co.kr' },
];
export const coupons: Coupon[] = [
  { id: 'c1', name: '첫 예약 쿠폰', discount: { kind: 'price', value: 10000 }, minPrice: 100000, expiresOn: '2027-01-31' },
  { id: 'c2', name: '평일 숙박 쿠폰', discount: { kind: 'percent', value: 10, max: 30000 }, minPrice: 0, expiresOn: '2027-02-28' },
];
