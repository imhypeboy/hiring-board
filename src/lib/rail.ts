import type { Application, Posting } from '../types';
import { DAY_MS, dayNum, kp, toDate, type KstParts } from './date';
import { upcoming } from './agenda';
import { SOON } from './stages';

export const RAIL_DAYS = 14;

export interface RailDay {
  /** 오늘부터 몇 번째 날 */
  i: number;
  date: KstParts;
  post: number;
  app: number;
}

/** 앞으로 14일 동안 날짜별 공고 마감·내 일정 건수 */
export function buildRail(apps: Application[], posts: Posting[], now: Date): RailDay[] {
  const today = dayNum(now);
  const days: RailDay[] = Array.from({ length: RAIL_DAYS }, (_, i) => ({
    i,
    date: kp(new Date(+now + i * DAY_MS)),
    post: 0,
    app: 0,
  }));
  for (const x of upcoming(apps, now)) {
    const day = days[dayNum(x.when) - today];
    if (day) day.app++;
  }
  for (const p of posts) {
    const d = toDate(p.deadline);
    if (!d || +d <= +now) continue;
    const day = days[dayNum(d) - today];
    if (day) day.post++;
  }
  return days;
}

export type Headline = { kind: 'soon'; n: number } | { kind: 'week'; n: number } | { kind: 'fortnight'; n: number } | { kind: 'none' };

/** 시즌 패널 헤드라인: 3일 안 → 7일 → 14일 → 없음 순 */
export function headline(days: RailDay[]): Headline {
  const sum = (to: number) => days.slice(0, to).reduce((s, c) => s + c.post + c.app, 0);
  const soon = sum(SOON + 1);
  if (soon) return { kind: 'soon', n: soon };
  const wk = sum(7);
  if (wk) return { kind: 'week', n: wk };
  const total = sum(RAIL_DAYS);
  return total ? { kind: 'fortnight', n: total } : { kind: 'none' };
}
