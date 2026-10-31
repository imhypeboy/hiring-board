import { useState } from 'react';
import { evBadge, type AgendaItem, type AgendaSplit, type AppItem } from '../lib/agenda';
import { fmtDate } from '../lib/date';
import { EXTERNAL, safeUrl } from '../lib/safe';
import { EV, SOON } from '../lib/stages';

interface Props {
  split: AgendaSplit;
  total: number;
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

function AgendaRow({ x, now }: { x: AgendaItem; now: Date }) {
  const b = evBadge(x, now);
  if (x.kind === 'post') {
    const p = x.post;
    const url = safeUrl(p.url);
    const inner = (
      <>
        <span className={`ubadge num ${b.cls}`}>{b.txt}</span>
        <span className="utxt">
          <span className="uco">
            <span className="n">{p.company}</span>
          </span>
          <span className="ut">{p.title}</span>
          <span className="ud num">공고 마감 · {fmtDate(p.deadline)}</span>
        </span>
      </>
    );
    return url ? (
      <a className="uitem" href={url} {...EXTERNAL}>
        {inner}
      </a>
    ) : (
      <div className="uitem">{inner}</div>
    );
  }
  const isDl = x.kind === 'dl';
  const t = x.kind === 'dl' ? { label: '서류 마감' } : EV[x.kind];
  const futureStart = x.start && x.start > now;
  return (
    <div className="uitem">
      <span className={`ubadge num ${b.cls}`}>{b.txt}</span>
      <span className="utxt">
        <span className="uco">
          <span className="n">{x.app.company}</span>
        </span>
        <span className="ut">{isDl ? x.app.role : x.ev?.title || t.label}</span>
        <span className="ud num">
          {t.label} · {futureStart && `${fmtDate(x.start)} ~ `}
          {fmtDate(x.when)}
          {isDl ? ' 마감' : '까지'}
        </span>
      </span>
    </div>
  );
}

export function AgendaList({ split, total, ready, now }: Props) {
  const { feature, list, soonCount } = split;
  return (
    <section className="card" aria-labelledby="agTitle">
      <div className="card-head">
        <h2 id="agTitle">다가오는 일정</h2>
        <span className="meta">{total > 0 && `${SOON}일 안 ${soonCount}건 · 빠른 순`}</span>
      </div>
      {feature && <FeatureCard x={feature} now={now} />}
      {!ready ? (
        <div className="empty">불러오는 중…</div>
      ) : list.length ? (
        <div className="ugrid">
          {list.map((x) => (
            <AgendaRow key={x.kind === 'post' ? 'p:' + x.post.id : `a:${x.app.id}:${x.ev?.id ?? 'dl'}`} x={x} now={now} />
          ))}
        </div>
      ) : (
        !feature && <p className="uempty">다가오는 일정이 없어요.</p>
      )}
    </section>
  );
}
