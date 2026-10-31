import type { Application, Posting } from '../types';
import { dday, fmtDate, timeOrInf, type Dday } from './date';
import { safeUrl } from './safe';
import { EV, SOON, eventsOf, hasAlert, needsCheck, stageOf } from './stages';

export interface Notif {
  /** 읽음 상태 키. 마감 단계(d3→d1→d0)가 바뀌면 ID가 바뀌어 다시 알림으로 올라와요 */
  id: string;
  /** 0이 가장 급함 */
  sev: number;
  cls: 'n-red' | 'n-orange' | 'n-blue' | 'n-purple';
  tcls: 'hot' | 'near' | 'ai' | 'info';
  tag: string;
  title: string;
  sub: string;
  when: string | null;
  /** 지원 상세를 열 ID */
  open?: string;
  /** 외부 링크 (safeUrl 통과) */
  url?: string | null;
}

const stg = (d: Dday) => (d.diff <= 0 ? 'd0' : d.diff <= 1 ? 'd1' : 'd3');
const urgent = (d: Dday) => d.diff <= 1;

export function buildNotifs(apps: Application[], posts: Posting[], now: Date): Notif[] {
  const out: Notif[] = [];

  for (const a of apps) {
    if (needsCheck(a, now)) {
      out.push({ id: 'chk:' + a.id, sev: 0, cls: 'n-red', tcls: 'hot', tag: '확인', title: `${a.company} 마감이 지났어요`, sub: '제출하셨나요? 상태를 바꿔 주세요', when: a.deadline, open: a.id });
      continue;
    }
    if (hasAlert(a))
      out.push({ id: `alert:${a.id}:${String(a.alert).length}`, sev: 0, cls: 'n-red', tcls: 'hot', tag: '결과', title: `${a.company} 결과가 게시됐어요`, sub: String(a.alert), when: null, open: a.id });

    for (const e of eventsOf(a)) {
      if (!e || e.done) continue;
      const end = e.end ?? e.start;
      const d = dday(end, now);
      if (!d || d.past || d.diff > SOON) continue;
      const ai = e.type === 'aitest';
      const label = (EV[e.type] ?? EV.etc).label;
      out.push({
        id: `ev:${a.id}:${e.id}:${stg(d)}`,
        sev: ai ? 0 : 1,
        cls: ai ? 'n-purple' : urgent(d) ? 'n-red' : 'n-orange',
        tcls: ai ? 'ai' : urgent(d) ? 'hot' : 'near',
        tag: d.txt,
        title: `${a.company} ${e.title || label} ${d.txt}`,
        sub: `${fmtDate(end)}까지`,
        when: end,
        open: a.id,
      });
    }

    const d = dday(a.deadline, now);
    if (stageOf(a).grp === 'todo' && d && !d.past && d.diff <= SOON)
      out.push({ id: `app:${a.id}:${stg(d)}`, sev: urgent(d) ? 1 : 2, cls: urgent(d) ? 'n-red' : 'n-orange', tcls: urgent(d) ? 'hot' : 'near', tag: d.txt, title: `${a.company} 지원서 마감 ${d.txt}`, sub: `${a.role} · ${fmtDate(a.deadline)}`, when: a.deadline, open: a.id });
  }

  for (const p of posts) {
    const d = dday(p.deadline, now);
    if (d?.past) continue;
    const url = safeUrl(p.url);
    if (d && d.diff <= SOON)
      out.push({ id: `post:${p.id}:${stg(d)}`, sev: urgent(d) ? 1 : 2, cls: urgent(d) ? 'n-red' : 'n-orange', tcls: urgent(d) ? 'hot' : 'near', tag: d.txt, title: `${p.company} 공고 마감 ${d.txt}`, sub: p.title, when: p.deadline, url });
    else if (p.isNew)
      out.push({ id: 'new:' + p.id, sev: 3, cls: 'n-blue', tcls: 'info', tag: '신규', title: `새 공고 · ${p.company}`, sub: p.title, when: p.deadline, url });
  }

  return out.sort((x, y) => x.sev - y.sev || timeOrInf(x.when) - timeOrInf(y.when));
}
