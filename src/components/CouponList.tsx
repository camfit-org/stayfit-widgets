import { daysUntil, shortDate, won } from './format';
import { StateMessage } from './States';

export interface Coupon {
  id: string;
  name: string;
  discount: { kind: 'price'; value: number } | { kind: 'percent'; value: number; max: number | null };
  minPrice: number;
  /** YYYY-MM-DD */
  expiresOn: string;
}

export function CouponList({ coupons }: { coupons: Coupon[] }) {
  if (!coupons.length) return <StateMessage text="쓸 수 있는 쿠폰이 없어요" />;
  return (
    <ul className="cf-list" aria-label="쿠폰">
      {coupons.map((c) => (
        <li key={c.id} className="cf-card cf-coupon">
          <strong className="cf-coupon__value">{c.discount.kind === 'price' ? won(c.discount.value) : `${c.discount.value}%`}</strong>
          <span>{c.name}</span>
          <span className="cf-sub">
            {[c.minPrice > 0 && `${won(c.minPrice)} 이상`, c.discount.kind === 'percent' && c.discount.max !== null && `최대 ${won(c.discount.max)}`].filter(Boolean).join(', ')}
          </span>
          <span className="cf-coupon__expire cf-sub">
            <span className="cf-chip cf-chip--warn">{daysUntil(c.expiresOn) > 0 ? `D-${daysUntil(c.expiresOn)}` : 'D-day'}</span>
            {shortDate(c.expiresOn)}까지
          </span>
        </li>
      ))}
    </ul>
  );
}
