import { useMemo, useState } from 'react';
import type { LoadState } from '../hooks/useBoardData';
import type { Application, Posting } from '../types';
import { dday, fmtDate } from '../lib/date';
import { sourceNotices, sourceStamp, type SourceLoad } from '../lib/sources';
import { POST_FILTERS, PAGE, alreadyApplied, selectPosts, type PostFilter } from '../lib/posts';
import { EXTERNAL, safeUrl } from '../lib/safe';
import { ArrowIcon, SearchIcon } from './Icons';

interface Props {
  posts: Posting[];
  apps: Application[];
  sources: SourceLoad[];
  state: LoadState;
  onReload: () => void;
  now: Date;
  /** 필터는 Board가 가져요. 새 공고 카드에서 "새로 들어온" 필터로 바꿀 수 있게 */
  filter: PostFilter;
  onFilterChange: (f: PostFilter) => void;
}

function SearchBox({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="searchbox">
      <SearchIcon />
      <input
        className="search"
        type="search"
        placeholder="회사명·직무 검색"
        aria-label="공고 검색"
        autoComplete="off"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

function FilterChips({ value, onChange }: { value: PostFilter; onChange: (v: PostFilter) => void }) {
  return (
    <div className="filters" role="group" aria-label="공고 필터">
      {POST_FILTERS.map((f) => (
        <button
          key={f.key}
          className="fchip"
          type="button"
          aria-pressed={value === f.key}
          onClick={() => onChange(f.key)}
        >
          {f.label}
        </button>
      ))}
    </div>
  );
}

/** 공고 카드. 카드 전체가 원문 링크라서 작은 버튼을 찾을 필요가 없어요 */
function PostCard({ p, apps, now }: { p: Posting; apps: Application[]; now: Date }) {
  const dd = dday(p.deadline, now);
  const url = p.sample ? null : safeUrl(p.url);
  const already = alreadyApplied(p, apps);
  // 색은 하루 안에 마감되는 공고에만
  const urgent = !!dd && dd.diff <= 1;
  const meta = [p.source, p.kind, p.career, p.fit && `적합도 ${p.fit}`].filter(Boolean).join(' · ');
  const body = (
    <>
      <span className="pcard-meta">
        {p.isNew && <b className="pcard-new">신규 </b>}
        {meta}
      </span>
      <span className="pcard-title">{p.title}</span>
      <span className="pcard-co">
        {p.company}
        {already && <span className="pcard-applied"> · 이미 지원한 회사</span>}
      </span>
      <span className="pcard-foot">
        <span className="pcard-dd num">
          <b className={urgent ? 'hot' : ''}>{dd ? dd.txt : '상시'}</b>
          {p.deadline && <span>{fmtDate(p.deadline)}</span>}
        </span>
        {url && (
          <span className="pcard-open">
            원문 보기
            <ArrowIcon />
          </span>
        )}
      </span>
    </>
  );
  return url ? (
    <a className="pcard" href={url} {...EXTERNAL} aria-label={`${p.company} ${p.title}, ${dd ? dd.txt : '상시채용'}, 원문 보기 (새 창)`}>
      {body}
    </a>
  ) : (
    <div className="pcard">{body}</div>
  );
}

export function PostFeed({ posts, apps, sources, state, now, filter, onFilterChange, onReload }: Props) {
  const [query, setQuery] = useState('');
  const [showAll, setShowAll] = useState(false);

  const list = useMemo(() => selectPosts(posts, filter, query, now), [posts, filter, query, now]);
  const shown = showAll ? list : list.slice(0, PAGE);
  const filtered = filter !== 'all' || query.trim() !== '';
  const notices = useMemo(() => sourceNotices(sources, now), [sources, now]);

  let body;
  if (state === 'loading') body = <div className="empty">불러오는 중…</div>;
  else if (state === 'error')
    body = (
      <div className="empty">
        공고를 불러오지 못했어요.{' '}
        <button className="feed-retry" type="button" onClick={onReload}>
          다시 시도
        </button>
      </div>
    );
  else if (!list.length) body = <div className="empty">{filtered ? '조건에 맞는 공고가 없어요' : '마감 전인 공고가 없어요'}</div>;
  else
    body = (
      <>
        <div className="pgrid">
          {shown.map((p) => (
            <PostCard key={p.id} p={p} apps={apps} now={now} />
          ))}
        </div>
        {list.length > PAGE && (
          <button className="feed-more" type="button" onClick={() => setShowAll((v) => !v)} aria-expanded={showAll}>
            {showAll ? '접기' : `${list.length - PAGE}건 더 보기`}
          </button>
        )}
      </>
    );

  return (
    <section className="section" aria-labelledby="poTitle">
      <div className="section-head">
        <h2 id="poTitle">채용공고</h2>
        <span className="section-meta">
          {[sourceStamp(sources), '마감 빠른 순'].filter(Boolean).join(' · ')}
        </span>
      </div>
      {state === 'ready' && notices.length > 0 && (
        <div className="feed-notice" role="status">
          {notices.map((n) => (
            <p key={n}>{n}</p>
          ))}
          {sources.some((s) => !s.ok) && (
            <button className="feed-retry" type="button" onClick={onReload}>
              다시 시도
            </button>
          )}
        </div>
      )}
      <div className="feed-tools">
        <SearchBox
          value={query}
          onChange={(v) => {
            setQuery(v);
            setShowAll(false);
          }}
        />
        <FilterChips
          value={filter}
          onChange={(f) => {
            onFilterChange(f);
            setShowAll(false);
          }}
        />
      </div>
      {body}
    </section>
  );
}
