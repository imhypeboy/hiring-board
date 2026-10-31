import type { AppEvent, AppEventType, Application, Stage, StageKey } from '../types';
import { dday, toDate } from './date';

export const STAGES: readonly Stage[] = [
  { k: 'review', label: '검토중', step: 0, grp: 'todo', cls: 's-review' },
  { k: 'writing', label: '작성중', step: 0, grp: 'todo', cls: 's-todo' },
  { k: 'submitted', label: '제출완료', step: 1, grp: 'wait', cls: 's-wait' },
  { k: 'doc_pass', label: '서류합격', step: 2, grp: 'wait', cls: 's-prog' },
  { k: 'test', label: 'AI역량·인적성', step: 3, grp: 'wait', cls: 's-ai' },
  { k: 'interview', label: '면접', step: 4, grp: 'wait', cls: 's-prog' },
  { k: 'offer', label: '최종합격', step: 5, grp: 'end', cls: 's-offer' },
  { k: 'rejected', label: '불합격', step: -1, grp: 'end', cls: 's-end' },
  { k: 'dropped', label: '포기', step: -1, grp: 'end', cls: 's-end' },
];

export const SMAP = Object.fromEntries(STAGES.map((s) => [s.k, s])) as Record<StageKey, Stage>;

export const EV: Record<AppEventType, { label: string; cls: string }> = {
  aitest: { label: 'AI역량검사', cls: 'e-ai' },
  test: { label: '인적성·코테', cls: 'e-test' },
  interview: { label: '면접', cls: 'e-int' },
  result: { label: '결과 발표', cls: 'e-res' },
  etc: { label: '일정', cls: 'e-etc' },
};

/** "마감 임박" 기준 일수 */
export const SOON = 3;

export const stageOf = (a: Application): Stage => SMAP[a.status] ?? SMAP.review;

/** 서류 마감이 지났는데 아직 작성·검토 단계 */
export function needsCheck(a: Application, now: Date = new Date()): boolean {
  const dd = dday(a.deadline, now);
  return stageOf(a).grp === 'todo' && !!dd && dd.past;
}

export const hasAlert = (a: Application) => !!a.alert && stageOf(a).grp !== 'end';

export const eventsOf = (a: Application): AppEvent[] => (Array.isArray(a.events) ? a.events : []);

/** 일정의 기준 시각: 끝 시각, 없으면 시작 시각 */
export const eventEnd = (e: AppEvent) => toDate(e.end) ?? toDate(e.start);
