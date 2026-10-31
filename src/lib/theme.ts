import type { Theme } from '../types';

/**
 * 시간대별 테마: 07:00~18:59 라이트, 19:00~06:59 다크.
 *
 * 여기만 예외로 **접속자 기기의 현지 시각**을 써요. D-day는 마감이 KST라 KST로 계산하지만,
 * 화면 밝기는 보는 사람 주변이 낮인지 밤인지가 기준이기 때문이에요.
 * ⚠️ index.html의 인라인 스크립트(첫 화면 깜빡임 방지)에도 같은 규칙이 있으니 함께 고쳐 주세요.
 */
export const DAY_START = 7;
export const NIGHT_START = 19;
export const THEME_KEY = 'board-theme';

/** 수동 선택. `until`(다음 전환 시각)이 지나면 다시 시간대 자동으로 돌아가요 */
export interface ThemeOverride {
  theme: Theme;
  until: string;
}

export function themeAt(d: Date): Theme {
  const h = d.getHours();
  return h >= DAY_START && h < NIGHT_START ? 'light' : 'dark';
}

/** 다음 자동 전환 시각 (07:00 또는 19:00) */
export function nextSwitch(d: Date): Date {
  const h = d.getHours();
  const next = new Date(d);
  next.setMinutes(0, 0, 0);
  if (h < DAY_START) next.setHours(DAY_START);
  else if (h < NIGHT_START) next.setHours(NIGHT_START);
  else {
    next.setDate(next.getDate() + 1);
    next.setHours(DAY_START);
  }
  return next;
}

export function isActive(o: ThemeOverride | null, now: Date): o is ThemeOverride {
  return !!o && (o.theme === 'light' || o.theme === 'dark') && +new Date(o.until) > +now;
}

export function resolveTheme(now: Date, o: ThemeOverride | null): Theme {
  return isActive(o, now) ? o.theme : themeAt(now);
}

/**
 * 토글: 지금과 반대 테마를 다음 전환 시각까지 유지.
 * 반대가 시간대 기본값과 같으면(= 수동 선택을 되돌림) override를 지워요.
 */
export function toggleTheme(now: Date, o: ThemeOverride | null): ThemeOverride | null {
  const next: Theme = resolveTheme(now, o) === 'dark' ? 'light' : 'dark';
  if (next === themeAt(now)) return null;
  return { theme: next, until: nextSwitch(now).toISOString() };
}

export function readOverride(): ThemeOverride | null {
  try {
    const raw = localStorage.getItem(THEME_KEY);
    return raw ? (JSON.parse(raw) as ThemeOverride) : null;
  } catch {
    return null;
  }
}

export function writeOverride(o: ThemeOverride | null): void {
  try {
    if (o) localStorage.setItem(THEME_KEY, JSON.stringify(o));
    else localStorage.removeItem(THEME_KEY);
  } catch {
    /* 저장이 막힌 브라우저에서는 이번 방문 동안만 유지 */
  }
}
