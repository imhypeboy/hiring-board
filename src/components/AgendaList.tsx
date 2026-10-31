import { useState, type ReactNode } from 'react';
import { evBadge, groupByDay, type AgendaGroup, type AgendaItem, type AgendaSplit, type AppItem } from '../lib/agenda';
import { fmtDate, kp, pad } from '../lib/date';
import { EXTERNAL, safeUrl } from '../lib/safe';
import { EV } from '../lib/stages';

interface Props {
  split: AgendaSplit;
  ready: boolean;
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
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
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

const MAIN_ROWS = 5;
const SIDE_CARDS = 3;

/** 가장 급한 날 = 큰 진한 카드. 진한 면은 페이지에서 이 카드 하나에만 써요 */
function MainCard({ group }: { group: AgendaGroup }) {
  const [all, setAll] = useState(false);
  const rows = all ? group.items : group.items.slice(0, MAIN_ROWS);
  const rest = group.items.length - MAIN_ROWS;
  return (
    <div className="bento-main">
      <p className="bento-label">{group.label} 마감</p>
      <p className="bento-count num">
        {group.items.length}
        <small>건</small>
      </p>
      <ul className="bento-list">
        {rows.map((x) => {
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
      {rest > 0 && (
        <button className="bento-more" type="button" onClick={() => setAll((v) => !v)} aria-expanded={all}>
          {all ? '접기' : `${rest}건 더 보기`}
        </button>
      )}
    </div>
  );
}

/** 그다음 날들 = 작은 회색 카드 */
function SideCard({ x, label }: { x: AgendaItem; label: string }) {
  const d = describe(x);
  return (
    <ItemShell url={d.url} className="bento-card">
      <span className="bc-label">{label} 마감</span>
      <span className="bc-title">{d.title}</span>
      <span className="bc-meta num">
        {d.company} · {timeOf(x.when)}
      </span>
    </ItemShell>
  );
}

export function AgendaList({ split, ready, now }: Props) {
  const { feature, list } = split;
  const groups = groupByDay(list, now);
  const [first, ...others] = groups;
  const side = others.flatMap((g) => g.items.map((x) => ({ x, label: g.label }))).slice(0, SIDE_CARDS);
  return (
    <section className="section" aria-labelledby="agTitle">
      <div className="section-head">
        <h2 id="agTitle">급한 마감</h2>
      </div>
      {feature && <FeatureCard x={feature} now={now} />}
      {!ready ? (
        <div className="empty">불러오는 중…</div>
      ) : first ? (
        <div className={`bento${side.length ? '' : ' solo'}`}>
          <MainCard group={first} />
          {side.length > 0 && (
            <div className="bento-side">
              {side.map(({ x, label }) => (
                <SideCard key={itemKey(x)} x={x} label={label} />
              ))}
            </div>
          )}
        </div>
      ) : (
        !feature && <p className="empty">다가오는 마감이 없어요.</p>
      )}
    </section>
  );
}
