import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { LoginRequired, Refused, type Checkout, type Choice, type Customer, type PayMethods, type Payment } from './checkout';
import { shortDate, won } from './format';
import { peopleLabel } from './PeoplePicker';
import { PayMethodPicker } from './PayMethodPicker';
import { Picture } from './Picture';
import { LoginPrompt, Skeleton, StateMessage } from './States';
import { useLoad } from './useLoad';
import type { PaymentFlow } from './usePayment';

/** 고객이 적은 것. 결제에 실패해도 남도록 PlaceBooking 이 들고 있는다 */
export type CheckoutForm = Customer & { agreed: boolean };

const Rows = ({ rows, total }: { rows: [string, string][]; total?: [string, string] }) => (
  <dl>
    {rows.map(([name, value]) => (
      <div key={name}>
        <dt>{name}</dt>
        <dd>{value}</dd>
      </div>
    ))}
    {total && (
      <div className="cf-summary__total">
        <dt>{total[0]}</dt>
        <dd>{total[1]}</dd>
      </div>
    )}
  </dl>
);

function Summary({ choice: { place, room, stay, people }, total }: { choice: Choice; total?: [string, string] }) {
  return (
    <div className="cf-card">
      <div className="cf-summary__head">
        <span className="cf-media"><Picture src={room.imageUrl ?? place.imageUrl} /></span>
        <span className="cf-room__body">
          <strong>{place.name}</strong>
          <span className="cf-sub">{room.name}</span>
        </span>
      </div>
      <Rows
        rows={[
          ['입실', [shortDate(stay.checkIn), room.checkIn].filter(Boolean).join(' ')],
          ['퇴실', [shortDate(stay.checkOut), room.checkOut].filter(Boolean).join(' ')],
          ['숙박', `${stay.nights}박`],
          ['인원', peopleLabel(people)],
        ]}
        total={total}
      />
    </div>
  );
}

const Notice = ({ children, alert }: { children: ReactNode; alert?: boolean }) => <div className="cf-notice" role={alert ? 'alert' : 'status'}>{children}</div>;
const OutLink = ({ href, children }: { href: string; children: ReactNode }) => (
  <a className="cf-link" href={href} target="_blank" rel="noopener noreferrer">{children}</a>
);

/** 이 화면에서 다시 눌러도 소용없는 거절. 다음에 할 일을 보인다. camfit: 캠핏에서 이어 갈 수 있다 */
const DEAD_ENDS: Record<string, { text: string; hint?: string; action: 'room' | 'again'; camfit?: boolean }> = {
  SOLD_OUT: { text: '방금 예약이 마감됐어요', hint: '다른 객실이나 날짜를 골라 주세요', action: 'room' },
  NOT_SUPPORTED: { text: '여기서는 예약할 수 없는 객실이에요', hint: '다른 객실을 고르거나 캠핏에서 예약해 주세요', action: 'room', camfit: true },
  NOT_LINKED: { text: '지금은 예약할 수 없는 숙소예요', hint: '다른 숙소나 객실을 골라 주세요', action: 'room' },
  INVALID_DATES: { text: '이 날짜로는 예약할 수 없어요', hint: '날짜를 다시 골라 주세요', action: 'room' },
  INVALID_PEOPLE: { text: '이 인원으로는 예약할 수 없어요', hint: '인원을 바꾸거나 다른 객실을 골라 주세요', action: 'room' },
  IDENTITY_REQUIRED: { text: '본인 인증을 해야 예약할 수 있는 숙소예요', hint: '캠핏에서 본인 인증을 마친 뒤 다시 확인해 주세요', action: 'again', camfit: true },
};

const contactDigits = (contact: string) => contact.replace(/[\s-]/g, '');
const errorsOf = (form: CheckoutForm) => ({
  name: form.name.trim() ? '' : '예약자 이름을 적어 주세요',
  contact: /^0\d{8,10}$/.test(contactDigits(form.contact)) ? '' : '연락처를 숫자로 정확히 적어 주세요',
  agreed: form.agreed ? '' : '환불 규정과 운영 정책에 동의해 주세요',
});
const NO_ERRORS = { name: '', contact: '', agreed: '' };

/** 사람인지 확인하는 칸. 고객이 직접 확인해야 할 때만 보인다 */
function HumanCheck({ guard, asking, onAsk }: { guard: NonNullable<Checkout['guard']>; asking: boolean; onAsk: (asking: boolean) => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const remove = guard(box.current!, onAsk);
    return () => {
      remove();
      onAsk(false);
    };
  }, [guard, onAsk]);
  return (
    <div className={asking ? 'cf-check cf-check--on' : 'cf-check'}>
      <p role="status">{asking && '아래에서 사람인지 확인하면 이어서 예약할 수 있어요'}</p>
      <div ref={box} />
    </div>
  );
}

interface Props {
  checkout: Checkout;
  choice: Choice;
  form: CheckoutForm | null;
  onForm: (form: CheckoutForm) => void;
  flow: PaymentFlow;
  /** 객실을 다시 고르러 간다 */
  onRooms: () => void;
}

export function CheckoutStep({ checkout, choice, form: saved, onForm, flow, onRooms }: Props) {
  const { place, room, stay, people } = choice;
  const order = { campId: place.id, zoneId: room.id, checkIn: stay.checkIn, checkOut: stay.checkOut, adults: people.adults, teens: people.teens, children: people.children };
  const problem = flow.state.step === 'form' ? flow.state.problem : null;
  const busy = flow.state.step === 'form' && flow.state.busy;
  const priceChanged = problem?.code === 'PRICE_CHANGED';
  const quote = useLoad('quote', () => checkout.quote(order));
  const [methods, setMethods] = useState<PayMethods | null>(null);
  const [tried, setTried] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [asking, setAsking] = useState(false);
  const element = useRef<HTMLFormElement>(null);
  const focusError = useRef(false);
  const id = useId();

  const data = quote.status === 'ready' ? quote.data : null;
  const form = saved ?? { name: data?.customer.name ?? '', contact: data?.customer.contact ?? '', request: '', agreed: false };

  // 금액이 바뀌었으면 새 금액을 다시 묻고, 동의도 다시 받는다
  useEffect(() => {
    if (!priceChanged) return;
    onForm({ ...form, agreed: false });
    setTried(false);
    quote.retry();
  }, [problem]);
  useEffect(() => {
    if (!focusError.current) return;
    focusError.current = false;
    element.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  });

  const again = () => {
    flow.reset();
    quote.retry();
  };
  const refused = problem && (problem instanceof LoginRequired || DEAD_ENDS[problem.code]) ? problem : quote.status === 'failed' && quote.error instanceof Refused ? quote.error : null;
  if (refused instanceof LoginRequired) {
    return <LoginPrompt text={blocked ? '로그인 창이 막혔어요. 브라우저에서 팝업을 허용해 주세요' : refused.message} onLogin={() => setBlocked(!checkout.login(again))} />;
  }
  if (refused) {
    const next = DEAD_ENDS[refused.code];
    return (
      <Notice alert>
        <strong>{refused.message || next?.text || '지금은 예약할 수 없어요'}</strong>
        {next?.hint && <p>{next.hint}</p>}
        {next?.camfit && <OutLink href={place.link}>캠핏에서 보기</OutLink>}
        <button type="button" className="cf-button" onClick={next?.action === 'room' ? onRooms : again}>
          {next?.action === 'room' ? '다시 고르기' : next ? '다시 확인하기' : '다시 시도'}
        </button>
      </Notice>
    );
  }
  if (quote.status === 'failed') return <StateMessage text="결제할 금액을 불러오지 못했어요" actionLabel="다시 시도" onAction={quote.retry} />;
  if (!data) return <Skeleton />;

  const { price, refund, policies, payment } = data;
  const free = price.total === 0;
  const errors = tried ? errorsOf(form) : NO_ERRORS;
  const change = (next: Partial<CheckoutForm>) => onForm({ ...form, ...next });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (busy || asking) return;
    if (Object.values(errorsOf(form)).some(Boolean)) {
      focusError.current = true;
      setTried(true);
      onForm({ ...form });
      return;
    }
    onForm(form);
    void flow.start(choice, order, { name: form.name.trim(), contact: contactDigits(form.contact), request: form.request.trim() }, data, methods);
  };
  const field = (key: 'name' | 'contact') => ({
    id: `${id}-${key}`,
    value: form[key],
    required: true,
    'aria-invalid': errors[key] !== '',
    'aria-describedby': errors[key] ? `${id}-${key}-error` : undefined,
    onChange: (event: { target: { value: string } }) => change({ [key]: event.target.value }),
  });
  const errorText = (key: keyof typeof errors) => errors[key] && <p id={`${id}-${key}-error`} className="cf-error">{errors[key]}</p>;

  return (
    <form ref={element} className="cf-summary" noValidate aria-busy={busy} onSubmit={submit}>
      {problem && (
        <Notice alert>
          <p>{priceChanged ? '금액이 바뀌었어요. 새 금액을 확인하고 다시 결제해 주세요' : problem.message || '결제하지 못했어요. 다시 시도해 주세요'}</p>
        </Notice>
      )}
      <Summary choice={choice} />

      <fieldset disabled={busy} className="cf-flow__part">
        <h3>예약자 정보</h3>
        <div className="cf-field">
          <label htmlFor={`${id}-name`}>이름 <span className="cf-sub">(필수)</span></label>
          <input type="text" autoComplete="name" maxLength={50} {...field('name')} />
          {errorText('name')}
        </div>
        <div className="cf-field">
          <label htmlFor={`${id}-contact`}>연락처 <span className="cf-sub">(필수)</span></label>
          <input type="tel" autoComplete="tel" maxLength={20} {...field('contact')} />
          {errorText('contact')}
        </div>
        <div className="cf-field">
          <label htmlFor={`${id}-request`}>요청 사항</label>
          <textarea id={`${id}-request`} rows={3} maxLength={500} value={form.request} onChange={(event) => change({ request: event.target.value })} />
        </div>
      </fieldset>

      <section className="cf-flow__part" aria-label="환불 규정과 운영 정책">
        <h3>환불 규정</h3>
        <div className="cf-card cf-policy">
          {refund.rules.length > 0 && <Rows rows={refund.rules.map(({ label, percent }) => [label, `${percent}% 환불`])} />}
          {refund.notice && <p className="cf-sub">{refund.notice}</p>}
        </div>
        {policies.length > 0 && (
          <>
            <h3>운영 정책</h3>
            <div className="cf-card cf-policy">
              {policies.map(({ title, content }, i) => (
                <details key={i}>
                  <summary>{title}</summary>
                  <p className="cf-sub">{content}</p>
                </details>
              ))}
            </div>
          </>
        )}
        <div className="cf-field">
          <label className="cf-agree">
            <input type="checkbox" required disabled={busy} checked={form.agreed} aria-invalid={errors.agreed !== ''} aria-describedby={errors.agreed ? `${id}-agreed-error` : undefined} onChange={(event) => change({ agreed: event.target.checked })} />
            <span>환불 규정과 운영 정책을 확인했고, 동의해요 <span className="cf-sub">(필수)</span></span>
          </label>
          {errorText('agreed')}
        </div>
      </section>

      <section className="cf-flow__part" aria-label="결제 금액">
        <h3>결제 금액</h3>
        <div className="cf-card cf-policy">
          <Rows rows={[['숙박료', won(price.room)], ['추가 요금', won(price.extra)]]} total={['합계', won(price.total)]} />
        </div>
      </section>

      {!free && (
        <section className="cf-flow__part" aria-label="결제 수단">
          <h3>결제 수단</h3>
          {!checkout.payable ? (
            <StateMessage text="지금은 결제할 수 없어요. 잠시 후 다시 이용해 주세요" />
          ) : checkout.newTab ? (
            <p className="cf-sub">새 탭에서 결제 수단을 고르고 결제해요. 마치면 이 화면으로 돌아와 주세요</p>
          ) : (
            <PayMethodPicker render={checkout.renderMethods} amount={price.total} variantKey={payment.variantKey} onReady={setMethods} />
          )}
        </section>
      )}
      {checkout.guard && <HumanCheck guard={checkout.guard} asking={asking} onAsk={setAsking} />}
      <button type="submit" className="cf-button" disabled={busy || asking || (!free && (!checkout.payable || (!checkout.newTab && !methods)))}>
        {busy ? '진행 중' : free ? '예약하기' : `${won(price.total)} 결제하기`}
      </button>
    </form>
  );
}

const untilText = (iso: string): string | null => {
  const until = new Date(iso);
  return Number.isNaN(until.getTime()) ? null : until.toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' });
};

/** 결제를 시작한 뒤, 결과를 알 때까지 */
export function ProgressStep({ checkout, step, payment, flow }: { checkout: Checkout; step: 'tab' | 'checking' | 'unsure' | 'login'; payment: Payment; flow: PaymentFlow }) {
  const [blocked, setBlocked] = useState(false);
  const until = untilText(payment.expiresAt);
  const stop = (
    <button type="button" className="cf-link" onClick={() => flow.stop(payment)}>
      결제 그만두기
    </button>
  );
  return (
    <div className="cf-summary">
      {step === 'checking' && (
        <Notice>
          <p>결제 결과를 확인하고 있어요. 잠시만 기다려 주세요</p>
        </Notice>
      )}
      {step === 'tab' && (
        <Notice>
          <p>새 탭에서 결제해 주세요. 결제를 마치면 이 화면이 바뀌어요</p>
          {until && <p className="cf-sub">{until}까지 결제해 주세요</p>}
          {blocked && <p role="alert">새 탭이 막혔어요. 브라우저에서 팝업을 허용해 주세요</p>}
          <button type="button" className="cf-button cf-button--line" onClick={() => setBlocked(!flow.reopen(payment))}>
            결제 탭 다시 열기
          </button>
          {stop}
        </Notice>
      )}
      {step === 'unsure' && (
        <Notice alert>
          <p>결제 결과를 아직 확인하지 못했어요. 이미 결제됐을 수 있으니 다시 확인해 주세요</p>
          <button type="button" className="cf-button" onClick={() => flow.check(payment)}>
            다시 확인하기
          </button>
          <p className="cf-sub">계속 확인되지 않으면 캠핏 예약 내역을 봐 주세요</p>
          <OutLink href={checkout.bookingsLink}>캠핏 예약 내역 보기</OutLink>
          {!payment.paymentKey && stop}
        </Notice>
      )}
      {step === 'login' && (
        <LoginPrompt
          text={blocked ? '로그인 창이 막혔어요. 브라우저에서 팝업을 허용해 주세요' : '로그인이 풀렸어요. 다시 로그인하면 결제 결과를 확인해요'}
          onLogin={() => setBlocked(!checkout.login(() => flow.check(payment)))}
        />
      )}
      <Summary choice={payment.choice} total={['결제할 금액', won(payment.amount)]} />
    </div>
  );
}

export function PaidStep({ choice, price, link, onRestart }: { choice: Choice; price: number; link: string; onRestart: () => void }) {
  return (
    <div className="cf-summary">
      <Notice>
        <span className="cf-chip cf-chip--point">예약 완료</span>
        <p>예약을 마쳤어요. 자세한 내용은 캠핏 예약 내역에서 볼 수 있어요</p>
        <OutLink href={link}>캠핏 예약 내역 보기</OutLink>
      </Notice>
      <Summary choice={choice} total={['결제 금액', won(price)]} />
      <button type="button" className="cf-button cf-button--line" onClick={onRestart}>
        처음으로
      </button>
    </div>
  );
}
