import { useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import '../styles.css';
import './guide.css';
import { BannerCarousel, BookingList, CouponList, ExhibitionList, LoginPrompt, StateMessage } from '../components';
import type { WidgetType } from '../protocol';
import { LOGIN_TEXT } from '../widget/text';
import { banners, bookings, coupons, exhibitions } from './samples';
import { SamplePlaces } from './SamplePlaces';

/*
 * 파트너용 가이드. 미리보기는 실제 컴포넌트를 그대로 그린다. 디자인을 고치면 가이드도 같이 바뀐다.
 * 설명은 서버(camfit-backend api/partner-client/services/partner-widget.js)의 규칙과 맞춰야 한다
 */
const ORIGIN = import.meta.env.VITE_WIDGET_ORIGIN || location.origin;
const noop = () => {};
const failed = <StateMessage text="불러오지 못했어요" actionLabel="다시 시도" onAction={noop} />;

interface Guide {
  type: WidgetType;
  name: string;
  summary: string;
  states: [string, ReactNode][];
  facts: [string, string][];
}

const GUIDES: Guide[] = [
  {
    type: 'banners',
    name: '배너',
    summary: '이미지 배너를 옆으로 넘겨 봅니다. 페이지 맨 위에 알맞습니다.',
    states: [['기본', <BannerCarousel banners={banners} />], ['불러오기 실패', failed]],
    facts: [
      ['로그인', '필요 없음'],
      ['나오는 내용', '파트너별로 지정한 배너. 최대 20개, 지정한 순서대로'],
      ['배치', '너비 800px 이상이면 두 장, 그보다 좁으면 한 장'],
      ['넘기기', '버튼을 누르거나 손으로 밀기. 저절로 넘어가지 않음'],
      ['누르면', '배너에 연결된 페이지를 새 창으로 엶. 연결된 페이지가 없으면 동작 없음'],
      ['이미지 비율', '첫 배너의 비율에 맞춤. 배너끼리 비율이 같아야 잘리지 않음'],
      ['배너가 없을 때', '아무것도 보이지 않고 자리도 차지하지 않음'],
    ],
  },
  {
    type: 'exhibitions',
    name: '기획전',
    summary: '숙소를 주제별로 묶은 캠핏 기획전을 카드로 보여 줍니다.',
    states: [['기본', <ExhibitionList exhibitions={exhibitions} />], ['기획전이 없을 때', <ExhibitionList exhibitions={[]} />], ['불러오기 실패', failed]],
    facts: [
      ['로그인', '필요 없음'],
      ['나오는 내용', '파트너별로 지정한 기획전. 최대 20개, 지정한 순서대로'],
      ['배치', '너비 640px 이상이면 세 칸, 그보다 좁으면 옆으로 밀어 보기'],
      ['누르면', '캠핏 기획전 페이지를 새 창으로 엶'],
      ['공개 기간', '기간이 끝난 기획전은 저절로 빠짐'],
    ],
  },
  {
    type: 'places',
    name: '숙소 예약',
    summary: '고객이 숙소, 날짜, 인원, 객실을 고르고 위젯 안에서 결제까지 마칩니다. 파트너 페이지는 그대로 있고, 결제를 마치면 위젯이 예약 완료 화면으로 바뀝니다. 미리보기를 눌러 끝까지 넘겨 볼 수 있으며 실제로 결제되지는 않습니다.',
    states: [
      ['기본', <SamplePlaces key="all" />],
      ['숙소가 한 곳일 때', <SamplePlaces key="one" count={1} />],
      ['숙소가 없을 때', <SamplePlaces key="none" count={0} />],
      ['불러오기 실패', failed],
    ],
    facts: [
      ['로그인', '객실을 고르고 다음을 누르면 캠핏 로그인 창이 따로 열림. 로그인하면 같은 페이지의 예약 내역과 쿠폰에도 함께 적용됨'],
      ['나오는 내용', '파트너와 연결된 숙소와 객실'],
      ['순서', '숙소 선택, 날짜와 객실 선택, 예약자 정보와 결제, 예약 완료. 숙소가 한 곳이면 날짜와 객실 선택부터 시작'],
      ['날짜', '한국 날짜로 오늘부터 고를 수 있음'],
      ['요금', '날짜를 고르기 전에는 최저가, 고른 뒤에는 그 기간과 인원의 총액. 결제 화면에서 숙박료와 추가 요금을 나누어 보여 줌'],
      ['예약할 수 없는 객실', '예약 불가로 표시되고 고를 수 없음'],
      ['결제', '토스페이먼츠로 결제함. PC에서는 위젯 자리가 결제 화면으로 바뀌었다가 돌아오고, 모바일에서는 새 탭에서 결제함'],
      ['결제하지 못했을 때', '이유를 보여 주고 다시 결제할 수 있음. 고른 내용과 적은 내용은 그대로 남음'],
      ['팝업이 막혔을 때', '팝업을 허용하라고 안내함. 다시 누르면 이어서 진행함'],
      ['배치', '너비 640px 이상이면 숙소 정보와 달력이 나란히, 그보다 좁으면 위아래로'],
    ],
  },
  {
    type: 'bookings',
    name: '예약 내역',
    summary: '고객이 캠핏에 로그인하면 파트너와 관련된 예약을 보여 줍니다.',
    states: [
      ['로그인 전', <LoginPrompt text={LOGIN_TEXT.bookings} onLogin={noop} />],
      ['로그인 후', <BookingList bookings={bookings} />],
      ['예약이 없을 때', <BookingList bookings={[]} />],
      ['불러오기 실패', failed],
    ],
    facts: [
      ['로그인', '필요함. 캠핏 로그인 창이 따로 열림'],
      ['나오는 내용', '파트너와 연결된 숙소의 예약과 파트너를 거친 예약. 최대 20건'],
      ['배치', '카드 하나의 너비는 320px 이상. 자리가 되는 만큼 나란히'],
      ['상태', '자리 확인 중, 결제 대기, 이용 예정, 이용 완료, 취소됨, 양도 완료'],
      ['누르면', '캠핏 예약 상세를 새 창으로 엶'],
    ],
  },
  {
    type: 'coupons',
    name: '쿠폰',
    summary: '고객이 가진 쿠폰 가운데 파트너 숙소에서 쓸 수 있는 것을 보여 줍니다.',
    states: [
      ['로그인 전', <LoginPrompt text={LOGIN_TEXT.coupons} onLogin={noop} />],
      ['로그인 후', <CouponList coupons={coupons} />],
      ['쿠폰이 없을 때', <CouponList coupons={[]} />],
      ['불러오기 실패', failed],
    ],
    facts: [
      ['로그인', '필요함. 캠핏 로그인 창이 따로 열림'],
      ['나오는 내용', '파트너와 연결된 숙소에서 쓸 수 있는 쿠폰. 최대 20장, 만료가 가까운 순서'],
      ['배치', '카드 하나의 너비는 320px 이상. 자리가 되는 만큼 나란히'],
      ['누르면', '동작 없음. 쿠폰은 캠핏에서 예약할 때 사용'],
    ],
  },
];

const START = `<script src="${ORIGIN}/camfit-widgets.js"></script>

<div id="camfit-exhibitions"></div>

<script>
  const camfit = CamfitSdk.init({ key: '발급받은 공개 키' });
  camfit.mount('#camfit-exhibitions', 'exhibitions');
</script>`;
const THEME = `CamfitSdk.init({
  key: '발급받은 공개 키',
  theme: { accent: '#2b3a55', radius: 8 },
});`;
const REACT = `function CamfitWidget({ type }) {
  const ref = useRef(null);
  useEffect(() => camfit.mount(ref.current, type), [type]);
  return <div ref={ref} />;
}`;

function Code({ children }: { children: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(children);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // 복사가 막힌 브라우저에서는 글을 직접 선택하면 된다
    }
  };
  return (
    <div className="g-code">
      <pre>{children}</pre>
      <button type="button" onClick={copy}>{copied ? '복사했어요' : '복사'}</button>
    </div>
  );
}

function Choices({ label, items, value, onChange }: { label: string; items: string[]; value: number; onChange: (index: number) => void }) {
  return (
    <div className="g-choices" role="group" aria-label={label}>
      {items.map((item, i) => (
        <button key={item} type="button" aria-pressed={i === value} onClick={() => onChange(i)}>{item}</button>
      ))}
    </div>
  );
}

const Facts = ({ rows }: { rows: [string, string][] }) => (
  <table className="g-facts">
    <tbody>{rows.map(([k, v]) => <tr key={k}><th scope="row">{k}</th><td>{v}</td></tr>)}</tbody>
  </table>
);

function Section({ guide }: { guide: Guide }) {
  // 로그인이 필요한 위젯은 내용이 보이는 «로그인 후»를 먼저 보인다
  const [state, setState] = useState(guide.states[0]![0] === '로그인 전' ? 1 : 0);
  const [narrow, setNarrow] = useState(0);
  return (
    <section id={guide.type}>
      <h2>{guide.name} <code>{guide.type}</code></h2>
      <p>{guide.summary}</p>
      <div className="g-bar">
        <Choices label="상태" items={guide.states.map(([name]) => name)} value={state} onChange={setState} />
        <Choices label="화면 너비" items={['PC', '모바일']} value={narrow} onChange={setNarrow} />
      </div>
      <div className="g-preview">
        <div className="cf-root" style={{ maxWidth: narrow ? 343 : undefined }}>{guide.states[state]![1]}</div>
      </div>
      <Code>{`camfit.mount('#넣을-자리', '${guide.type}');`}</Code>
      <Facts rows={guide.facts} />
    </section>
  );
}

createRoot(document.getElementById('root')!).render(
  <div className="g-page">
    <nav aria-label="목차">
      <strong>캠핏 위젯 가이드 <span className="g-badge">Type3</span></strong>
      <a href="#start">시작하기</a>
      {GUIDES.map((g) => <a key={g.type} href={`#${g.type}`}>{g.name}</a>)}
      <a href="#theme">모양 바꾸기</a>
      <a href="#more">알아 둘 것</a>
    </nav>
    <main>
      <h1>캠핏 위젯 가이드 <span className="g-badge">Type3</span></h1>
      <p>파트너 사이트에 캠핏의 배너, 기획전, 숙소 예약, 예약 내역, 쿠폰을 넣는 방법입니다. 미리보기의 배너와 기획전은 캠핏에 실제로 등록된 것입니다. 숙소 예약, 예약 내역, 쿠폰은 예시이며, 여기 나오는 숙소는 실제로 없는 곳입니다.</p>

      <section id="start">
        <h2>시작하기</h2>
        <p>캠핏에 위젯을 넣을 사이트 주소를 알려 주시면 공개 키를 드립니다. 아래 코드를 페이지에 넣으면 기획전이 나타납니다.</p>
        <Code>{START}</Code>
        <p>위젯을 더 넣을 때는 자리를 하나 더 만들고 <code>mount</code>만 다시 부릅니다. 높이는 내용에 맞춰 저절로 바뀌므로 정하지 않아도 됩니다.</p>
      </section>

      {GUIDES.map((g) => <Section key={g.type} guide={g} />)}

      <section id="theme">
        <h2>모양 바꾸기</h2>
        <p>사이트에 맞게 네 가지를 바꿀 수 있습니다. 적지 않으면 기본값을 씁니다.</p>
        <Code>{THEME}</Code>
        <Facts
          rows={[
            ['accent', '버튼 색. #2b3a55처럼 여섯 자리로 적음. 글자색은 잘 보이는 쪽으로 저절로 정해짐'],
            ['radius', '카드와 이미지의 모서리 둥글기. 0부터 24까지'],
            ['font', '글꼴 이름. 고객 기기에 설치된 글꼴만 적용됨'],
            ['dark', '어두운 배경에 넣을 때 true'],
          ]}
        />
      </section>

      <section id="more">
        <h2>알아 둘 것</h2>
        <Facts
          rows={[
            ['공개 키', '페이지에 보여도 되는 값. 캠핏에 등록한 사이트에서만 동작함'],
            ['로그인', '한 번 로그인하면 같은 페이지의 예약 내역과 쿠폰에 함께 적용됨. 탭을 닫으면 풀림'],
            ['고객 정보', '예약, 쿠폰, 결제 정보는 위젯 안에만 보이며 파트너 페이지에서 읽을 수 없음'],
            ['불러오기 실패', '사이트 주소가 등록됐는지, 공개 키가 맞는지 먼저 확인'],
            ['위젯 빼기', 'mount가 돌려준 함수를 부르면 사라짐'],
          ]}
        />
        <h3>React에서 쓰기</h3>
        <p>화면에서 사라질 때 위젯도 함께 정리되도록 <code>mount</code>의 결과를 그대로 돌려줍니다.</p>
        <Code>{REACT}</Code>
      </section>
    </main>
  </div>,
);
