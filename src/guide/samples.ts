import type { Banner, Booking, Coupon, Exhibition } from '../components';

/*
 * 데모와 가이드에 쓰는 값. 2026-12-31 에 캠핏에서 옮겨 적었고 저절로 바뀌지 않는다.
 * 배너와 기획전은 캠핏에 등록된 그대로다. 예약은 실제 숙소, 객실, 주말 요금으로 꾸민 예시이고 고객의 예약이 아니다.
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
  { id: 'r1', placeName: '오크힐 글램핑', roomName: 'A타입', imageUrl: `${S3}/20260619_dcf25cd897.png`, checkIn: '2027-01-15', checkOut: '2027-01-17', price: 360000, status: 'upcoming', link: 'https://camfit.co.kr/camp/669f95d3b4364d001e8b93a6' },
  { id: 'r2', placeName: '힐링 가평오토캠핑장&글램핑', roomName: 'D구역(글램핑)', imageUrl: `${S3}/_b86fc4101d.jpg`, checkIn: '2026-11-07', checkOut: '2026-11-08', price: 200000, status: 'done', link: 'https://camfit.co.kr/camp/676a75aac447e5001d033e5f' },
  { id: 'r3', placeName: '천안 몽키캠핑장', roomName: 'VIP글램핑', imageUrl: `${S3}/1_17e2209cf1.jpg`, checkIn: '2026-10-30', checkOut: '2026-11-01', price: 518000, status: 'cancelled', link: 'https://camfit.co.kr/camp/6540a9e9e1c9f9001eebdd69' },
];
export const coupons: Coupon[] = [
  { id: 'c1', name: '숙박 할인 쿠폰', discount: { kind: 'price', value: 20000 }, minPrice: 70000, expiresOn: '2027-01-31' },
  { id: 'c2', name: '숙박 할인 쿠폰', discount: { kind: 'price', value: 10000 }, minPrice: 30000, expiresOn: '2027-01-31' },
  { id: 'c3', name: '숙박 5% 할인 쿠폰', discount: { kind: 'percent', value: 5, max: null }, minPrice: 30000, expiresOn: '2027-12-31' },
];
