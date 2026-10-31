import { useState } from 'react';
import { evBadge, groupByDay, type AgendaItem, type AgendaSplit, type AppItem } from '../lib/agenda';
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

/** 시각만 (예: 23:59). 날짜는 묶음 제목에 있어요 */
const timeOf = (d: Date) => {
  const p = kp(d);
  return `${pad(p.h)}:${pad(p.mi)}`;
};

function AgendaRow({ x, now }: { x: AgendaItem; now: Date }) {
  if (x.kind === 'post') {
    const p = x.post;
    const url = safeUrl(p.url);
    const inner = (
      <>
        <span className="utxt">
          <span className="uco">
            <span className="n">{p.company}</span>
          </span>
          <span className="ut">{p.title}</span>
        </span>
        <span className="utime num">{timeOf(x.when)}</span>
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
  const live = x.start && x.start <= now;
  return (
    <div className="uitem">
      <span className="utxt">
        <span className="uco">
          <span className="n">{x.app.company}</span>
        </span>
        <span className="ut">
          {t.label} · {isDl ? x.app.role : x.ev?.title || t.label}
          {live && ' · 진행 중'}
        </span>
      </span>
      <span className="utime num">{timeOf(x.when)}</span>
    </div>
  );
}

const itemKey = (x: AgendaItem) => (x.kind === 'post' ? 'p:' + x.post.id : `a:${x.app.id}:${x.ev?.id ?? 'dl'}`);

export function AgendaList({ split, ready, now }: Props) {
  const { feature, list } = split;
  const groups = groupByDay(list, now);
  return (
    <section className="card" aria-labelledby="agTitle">
      <div className="card-head">
        <h2 id="agTitle">다가오는 일정</h2>
      </div>
      {feature && <FeatureCard x={feature} now={now} />}
      {!ready ? (
        <div className="empty">불러오는 중…</div>
      ) : groups.length ? (
        groups.map((g) => (
          <div className="agroup" key={g.diff}>
            <h3 className={`agroup-h${g.diff === 0 ? ' today' : ''}`}>
              {g.label} 마감 <span className="num">{g.items.length}건</span>
            </h3>
            <div className="ugrid">
              {g.items.map((x) => (
                <AgendaRow key={itemKey(x)} x={x} now={now} />
              ))}
            </div>
          </div>
        ))
      ) : (
        !feature && <p className="uempty">다가오는 일정이 없어요.</p>
      )}
    </section>
  );
}
