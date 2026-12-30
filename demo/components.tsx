import type { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import '../src/styles.css';
import { BannerCarousel, BookingList, CouponList, ExhibitionList, LoginPrompt } from '../src/components';
import { banners, bookings, coupons, exhibitions } from './samples';

const Block = ({ title, children }: { title: string; children: ReactNode }) => (
  <section style={{ marginBottom: 48 }}>
    <h2 style={{ fontSize: 18, fontFamily: 'system-ui' }}>{title}</h2>
    <div className="cf-root">{children}</div>
  </section>
);

createRoot(document.getElementById('root')!).render(
  <main style={{ maxWidth: 720, margin: '0 auto', padding: '24px 20px' }}>
    <p style={{ fontFamily: 'system-ui', fontSize: 14 }}>모두 예시 값입니다. 예약 내역과 쿠폰은 아직 API에 연결하지 않았습니다.</p>
    <Block title="배너"><BannerCarousel banners={banners} /></Block>
    <Block title="기획전 목록"><ExhibitionList exhibitions={exhibitions} /></Block>
    <Block title="예약 내역"><BookingList bookings={bookings} /></Block>
    <Block title="쿠폰 목록"><CouponList coupons={coupons} /></Block>
    <Block title="로그인 전"><LoginPrompt text="로그인하면 예약 내역을 볼 수 있어요" onLogin={() => {}} /></Block>
  </main>,
);
