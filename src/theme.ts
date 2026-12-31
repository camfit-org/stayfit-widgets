import type { WidgetTheme } from './protocol';

const HEX = /^#[0-9a-f]{6}$/i;
const FONT = /^[\p{L}\p{N} ,'"_-]{1,100}$/u;

/** 강조색 위의 글자색. 검정과 흰색 가운데 대비가 큰 쪽(WCAG 상대 휘도) */
export function textOn(hex: string): '#000000' | '#ffffff' {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  const light = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return 1.05 / (light + 0.05) >= (light + 0.05) / 0.05 ? '#ffffff' : '#000000';
}

/** 어두운 배경용 값. 캠핏 디자인 시스템의 회색, 초록, 주황 단계에서 골랐다 */
const DARK: Record<string, string> = {
  '--cf-accent': '#ffffff',
  '--cf-on-accent': '#0a0a0a',
  '--cf-text': '#f5f6f8',
  '--cf-text-sub': '#b6b9bb',
  '--cf-line': '#44484d',
  '--cf-fill': '#35383b',
  '--cf-surface': '#282b2d',
  '--cf-point': '#34e59b',
  '--cf-point-fill': '#0d3d29',
  '--cf-warn': '#ffa75e',
  '--cf-warn-fill': '#4a2a10',
};

/** 파트너가 준 값 가운데 모양이 맞는 것만 CSS 변수로 바꾼다. 틀린 값은 버리고 기본값을 쓴다 */
export function themeVars(theme: WidgetTheme = {}): Record<string, string> {
  const vars: Record<string, string> = theme.dark === true ? { ...DARK } : {};
  if (typeof theme.accent === 'string' && HEX.test(theme.accent)) {
    vars['--cf-accent'] = theme.accent;
    vars['--cf-on-accent'] = textOn(theme.accent);
  }
  if (typeof theme.radius === 'number' && theme.radius >= 0 && theme.radius <= 24) vars['--cf-radius'] = `${theme.radius}px`;
  if (typeof theme.font === 'string' && FONT.test(theme.font)) vars['--cf-font'] = theme.font;
  return vars;
}
