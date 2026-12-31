import { WIDGET_TYPES, isFromWidget, type ToWidget, type WidgetTheme, type WidgetType } from '../protocol';

export interface InitOptions {
  /** 캠핏이 발급한 공개 키(pk_…). 등록한 사이트에서만 동작한다 */
  key: string;
  theme?: WidgetTheme;
  /** 시험용. 적지 않으면 운영 주소를 쓴다 */
  widgetOrigin?: string;
  apiBase?: string;
}

const TITLES: Record<WidgetType, string> = { exhibitions: '캠핏 기획전', banners: '캠핏 배너', places: '캠핏 숙소 예약', bookings: '캠핏 예약 내역', coupons: '캠핏 쿠폰' };
const DEFAULT_WIDGET_ORIGIN = import.meta.env.VITE_WIDGET_ORIGIN ?? '';
const DEFAULT_API_BASE = import.meta.env.VITE_API_BASE ?? '';
const MAX_HEIGHT = 4000;

async function openSession(apiBase: string, key: string): Promise<{ clientId: string; session: string }> {
  const res = await fetch(`${apiBase}/partner/web/v1/widget/session`, { method: 'POST', headers: { 'X-Camfit-Key': key } });
  if (!res.ok) throw new Error(`캠핏 위젯을 시작하지 못했습니다(${res.status})`);
  return (await res.json()) as { clientId: string; session: string };
}

export function init(options: InitOptions) {
  const widgetOrigin = options.widgetOrigin ?? DEFAULT_WIDGET_ORIGIN;
  const apiBase = options.apiBase ?? DEFAULT_API_BASE;
  if (!widgetOrigin || !apiBase) throw new Error('캠핏 위젯 주소가 설정되지 않았습니다');

  return {
    /** target 안에 위젯을 그린다. 돌려준 함수를 부르면 걷어 낸다 */
    mount(target: string | HTMLElement, widget: WidgetType): () => void {
      const host = typeof target === 'string' ? document.querySelector<HTMLElement>(target) : target;
      if (!host) throw new Error(`위젯을 넣을 자리를 찾지 못했습니다: ${String(target)}`);
      if (!WIDGET_TYPES.includes(widget)) throw new Error(`없는 위젯입니다: ${String(widget)}`);

      const frame = document.createElement('iframe');
      frame.title = TITLES[widget];
      // 위젯마다 다른 이름을 준다. 새로 고쳐도 같은 이름이라 하던 결제를 자기 위젯에서만 이어 간다
      let n = 0;
      while (document.querySelector(`iframe[name="camfit-${widget}-${n}"]`)) n += 1;
      frame.name = `camfit-${widget}-${n}`;
      frame.src = `${widgetOrigin}/widget.html`;
      frame.style.cssText = 'display:block;width:100%;height:0;border:0;color-scheme:light';

      const post = (message: ToWidget) => frame.contentWindow?.postMessage(message, widgetOrigin);
      const start = async () => {
        try {
          const { clientId, session } = await openSession(apiBase, options.key);
          post({ source: 'camfit-sdk', kind: 'start', widget, clientId, session, theme: options.theme ?? {} });
        } catch (error) {
          console.error(error);
          post({ source: 'camfit-sdk', kind: 'failed' });
        }
      };
      const onMessage = (event: MessageEvent) => {
        // 이 iframe 이, 캠핏 주소에서 보낸 말만 듣는다
        // 파트너가 iframe 을 직접 지우면 contentWindow 가 null 이라, null 끼리 같다고 보지 않게 먼저 거른다
        if (!frame.contentWindow || event.source !== frame.contentWindow || event.origin !== widgetOrigin || !isFromWidget(event.data)) return;
        if (event.data.kind === 'height') {
          const height = Number(event.data.height);
          if (height >= 0) frame.style.height = `${Math.min(Math.ceil(height), MAX_HEIGHT)}px`;
        } else void start();
      };
      window.addEventListener('message', onMessage);
      host.appendChild(frame);
      return () => {
        window.removeEventListener('message', onMessage);
        frame.remove();
      };
    },
  };
}
