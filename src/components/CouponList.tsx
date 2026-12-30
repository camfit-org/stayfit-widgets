import { shortDate, won } from './format';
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
        <li key={c.id} className="cf-coupon">
          <strong className="cf-coupon__value">{c.discount.kind === 'price' ? won(c.discount.value) : `${c.discount.value}%`}</strong>
          <span className="cf-coupon__body">
            <span>{c.name}</span>
            <span className="cf-sub">
              {[
                c.minPrice > 0 && `${won(c.minPrice)} 이상`,
                c.discount.kind === 'percent' && c.discount.max !== null && `최대 ${won(c.discount.max)}`,
                `${shortDate(c.expiresOn)}까지`,
              ]
                .filter(Boolean)
                .join(', ')}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}
