import { useState, type ReactNode } from 'react';
import { evBadge, groupByDay, type AgendaItem, type AgendaSplit, type AppItem } from '../lib/agenda';
import { dayNum, fmtDate, kp, pad } from '../lib/date';
import { EXTERNAL, safeUrl } from '../lib/safe';
import { EV } from '../lib/stages';

interface Props {
  split: AgendaSplit;
  onDay: (day: number) => void;
  now: Date;
}

/** 14일 안의 AI역량검사 강조 카드 (지원 기록이 있을 때만 나타나요) */
function FeatureCard({ x, now }: { x: AppItem; now: Date }) {
  const [open, setOpen] = useState(false);
  const e = x.ev!;
  const url = safeUrl(e.url);
  const b = evBadge(x, now);
  const notes = String(e.note || '').split('\n').filter(Boolean);
  return (
    <div className="feature">
      <div className="feature-head">
        <span className="eyebrow">놓치면 안 돼요 · AI역량검사</span>
        <span className={`badge ${b.cls} num`}>{b.txt}</span>
      </div>
      <h3>
        {x.app.company} {e.title || 'AI역량검사'}
      </h3>
      <div className="when num">
        {x.start && `${fmtDate(e.start)} ~ `}
        {fmtDate(e.end ?? e.start)} 마감
      </div>
      {notes.length > 0 && (
        <details open={open} onToggle={(ev) => setOpen(ev.currentTarget.open)}>
          <summary>응시 전 확인사항 {notes.length}</summary>
          <ul>
            {notes.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
        </details>
      )}
      {url && (
        <a className="btn ai" href={url} {...EXTERNAL}>
          응시 사이트 열기
        </a>
      )}
    </div>
  );
}

/** 시각만 (예: 23:59) */
const timeOf = (d: Date) => {
  const p = kp(d);
  return `${pad(p.h)}:${pad(p.mi)}`;
};

const itemKey = (x: AgendaItem) => (x.kind === 'post' ? 'p:' + x.post.id : `a:${x.app.id}:${x.ev?.id ?? 'dl'}`);

/** 한 줄(또는 카드)에 들어갈 글자: 회사, 제목, 링크 */
function describe(x: AgendaItem) {
  if (x.kind === 'post') return { company: x.post.company, title: x.post.title, url: safeUrl(x.post.url) };
  const t = x.kind === 'dl' ? '서류 마감' : EV[x.kind].label;
  return { company: x.app.company, title: `${t} · ${x.kind === 'dl' ? x.app.role : x.ev?.title || t}`, url: null };
}

/** 링크가 있으면 <a>, 없으면 <div> */
function ItemShell({ url, className, children }: { url: string | null; className: string; children: ReactNode }) {
  return url ? (
    <a className={className} href={url} {...EXTERNAL}>
      {children}
    </a>
  ) : (
    <div className={className}>{children}</div>
  );
}

export function AgendaList({ split, onDay, now }: Props) {
  const [first] = groupByDay(split.list.filter(x => x.kind === "post"), now);
  if (!first) return split.feature ? <FeatureCard x={split.feature} now={now} /> : null;
  const date = dayNum(first.items[0]!.when);
  return (
    <section className="bento-main" aria-labelledby="agTitle">
      {split.feature && <FeatureCard x={split.feature} now={now} />}
      <div className="section-head">
        <h2 id="agTitle">{first.label} 마감 <span className="bento-label">{first.items.length}건</span></h2>
        <button type="button" className="bento-more" onClick={() => onDay(date)}>모두 보기</button>
      </div>
      <ul className="bento-list">
        {first.items.slice(0, 3).map(x => {
          const d = describe(x);
          return (
            <li key={itemKey(x)}>
              <ItemShell url={d.url} className="brow">
                <span className="brow-co">{d.company}</span>
                <span className="brow-t">{d.title}</span>
                <span className="brow-time num">{timeOf(x.when)}</span>
              </ItemShell>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
