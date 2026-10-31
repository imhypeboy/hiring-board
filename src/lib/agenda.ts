import type { AppEvent, AppEventType, Application, Posting } from '../types';
import { DAY_MS, dday, fmtDate, toDate } from './date';
import { SOON, eventEnd, eventsOf, stageOf } from './stages';

export type AppItem = {
  kind: AppEventType | 'dl';
  app: Application;
  /** 서류 마감이면 null */
  ev: AppEvent | null;
  when: Date;
  start: Date | null;
};
export type PostItem = { kind: 'post'; post: Posting; when: Date; start: null };
export type AgendaItem = AppItem | PostItem;

/** 지원 기록의 모든 일정 + 작성 단계 지원의 서류 마감 (시각 순) */
export function allEvents(apps: Application[]): AppItem[] {
  const out: AppItem[] = [];
  for (const a of apps) {
    for (const e of eventsOf(a)) {
      if (!e || !e.id) continue;
      const end = eventEnd(e);
      if (!end) continue;
      out.push({ kind: e.type, app: a, ev: e, when: end, start: toDate(e.start) });
    }
    if (stageOf(a).grp === 'todo') {
      const d = toDate(a.deadline);
      if (d) out.push({ kind: 'dl', app: a, ev: null, when: d, start: null });
    }
  }
  return out.sort((x, y) => +x.when - +y.when);
}

/** 아직 끝나지 않은 일정 */
export function upcoming(apps: Application[], now: Date): AppItem[] {
  return allEvents(apps).filter((x) => !x.ev?.done && +x.when > +now);
}

/** "다가오는 일정": 내 일정 + SOON일 안에 마감되는 공고 */
export function agendaItems(apps: Application[], posts: Posting[], now: Date): AgendaItem[] {
  const out: AgendaItem[] = [...upcoming(apps, now)];
  for (const p of posts) {
    const d = toDate(p.deadline);
    if (!d || +d <= +now || +d - +now > (SOON + 1) * DAY_MS) continue;
    if ((dday(d, now)?.diff ?? Infinity) <= SOON) out.push({ kind: 'post', post: p, when: d, start: null });
  }
  return out.sort((x, y) => +x.when - +y.when);
}

export interface AgendaSplit {
  /** 14일 안의 AI역량검사 하나를 강조 카드로 */
  feature: AppItem | null;
  /** 강조 카드를 뺀 목록 (임박 전부 + 최대 4칸까지 채움) */
  list: AgendaItem[];
  /** SOON일 안 건수 (강조 카드 포함) */
  soonCount: number;
}

export function splitAgenda(items: AgendaItem[], now: Date): AgendaSplit {
  const feature =
    (items.find((x) => x.kind === 'aitest' && +x.when - +now < 14 * DAY_MS) as AppItem | undefined) ?? null;
  const isSoon = (x: AgendaItem) => (dday(x.when, now)?.diff ?? Infinity) <= SOON;
  const rest = items.filter((x) => x !== feature);
  const near = rest.filter(isSoon);
  const later = rest.filter((x) => !near.includes(x)).slice(0, Math.max(0, 4 - near.length));
  return {
    feature,
    list: [...near, ...later],
    soonCount: near.length + (feature && isSoon(feature) ? 1 : 0),
  };
}

export interface AgendaGroup {
  /** 오늘부터 며칠 뒤 (KST) */
  diff: number;
  /** 오늘 / 내일 / 모레 / 11.4 (수) */
  label: string;
  items: AgendaItem[];
}

/** 날짜(KST)별로 묶기. 줄마다 D-day 배지를 다는 대신 묶음 제목에 한 번만 적어요 */
export function groupByDay(items: AgendaItem[], now: Date): AgendaGroup[] {
  const groups: AgendaGroup[] = [];
  for (const x of items) {
    const diff = dday(x.when, now)?.diff ?? 0;
    let g = groups.find((v) => v.diff === diff);
    if (!g) {
      const label = diff === 0 ? '오늘' : diff === 1 ? '내일' : diff === 2 ? '모레' : fmtDate(x.when, false);
      g = { diff, label, items: [] };
      groups.push(g);
    }
    g.items.push(x);
  }
  return groups.sort((a, b) => a.diff - b.diff);
}

export type BadgeCls = 'b-live' | 'b-hot' | 'b-near' | 'b-far';

export function evBadge(x: AgendaItem, now: Date): { cls: BadgeCls; txt: string } {
  const d = dday(x.when, now)!;
  if (x.start && x.start <= now && x.when > now) return { cls: 'b-live', txt: '진행 중 · ' + d.txt };
  return { cls: d.cls === 'hot' ? 'b-hot' : d.cls === 'near' ? 'b-near' : 'b-far', txt: d.txt };
}
