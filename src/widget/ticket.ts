import type { PayOrder } from '../components';

/** iframe → 결제 탭. 결제 하나를 마치는 데 필요한 값. 같은 캠핏 주소끼리만 주고받는다 */
export interface PayTicket {
  source: 'camfit-pay-ticket';
  session: string;
  token: string;
  vars: Record<string, string>;
  order: PayOrder;
}
/** iframe → 결제 탭. wait 는 예약을 만들고 있으니 기다리라는 말, paid 는 위젯이 결제를 확인했다는 말이다 */
export type ToPayTab = PayTicket | { source: 'camfit-pay-wait' } | { source: 'camfit-pay-paid'; paymentId: string };

const SOURCES: unknown[] = ['camfit-pay-ticket', 'camfit-pay-wait', 'camfit-pay-paid'] satisfies ToPayTab['source'][];
export const isToPayTab = (data: unknown): data is ToPayTab => typeof data === 'object' && data !== null && SOURCES.includes((data as ToPayTab).source);
