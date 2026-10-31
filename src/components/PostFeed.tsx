import { useMemo, useState } from 'react';
import type { LoadState } from '../hooks/useBoardData';
import type { Application, Posting, Radar } from '../types';
import { dday, fmtDate, fmtStamp } from '../lib/date';
import { POST_FILTERS, PAGE, alreadyApplied, selectPosts, type PostFilter } from '../lib/posts';
import { EXTERNAL, safeUrl } from '../lib/safe';
import { SearchIcon } from './Icons';

interface Props {
  posts: Posting[];
  apps: Application[];
  radar: Radar | null;
  state: LoadState;
  now: Date;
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

const FIT_CLS: Record<string, string> = { 높음: 'fit-h', 보통: 'fit-m', 낮음: 'fit-l' };

function PostItem({ p, apps, now }: { p: Posting; apps: Application[]; now: Date }) {
  const dd = dday(p.deadline, now);
  const url = p.sample ? null : safeUrl(p.url);
  const already = alreadyApplied(p, apps);
  const dcls = dd ? (dd.cls === 'hot' ? 'hot' : dd.cls === 'near' ? 'near' : '') : '';
  return (
    <div className={`post${dd && dd.diff <= 1 ? ' hot' : ''}`}>
      <div>
        <div className="pc">
          {p.company}
          {p.source && ` · ${p.source}`}
        </div>
        <div className="pt">{p.title}</div>
        <div className="tags">
          {p.isNew && <span className="new">신규</span>}
          {p.fit && <span className={FIT_CLS[p.fit] ?? 'fit-l'}>적합도 {p.fit}</span>}
          {already && <span className="applied">이미 지원한 회사</span>}
          {p.kind && <span className="k">{p.kind}</span>}
          {p.career && <span className="k">{p.career}</span>}
        </div>
      </div>
      <div className="dd">
        {dd ? (
          <>
            <b className={`num ${dcls}`}>{dd.txt}</b>
            <span className="num">{fmtDate(p.deadline)}</span>
          </>
        ) : (
          <b>상시</b>
        )}
      </div>
      {url && (
        <div className="pfoot">
          <div className="acts">
            <a className="oline" href={url} {...EXTERNAL}>
              원문 보기
            </a>
          </div>
        </div>
      )}
    </div>
  );
}

export function PostFeed({ posts, apps, radar, state, now }: Props) {
  const [filter, setFilter] = useState<PostFilter>('all');
  const [query, setQuery] = useState('');
  const [showAll, setShowAll] = useState(false);

  const list = useMemo(() => selectPosts(posts, filter, query, now), [posts, filter, query, now]);
  const shown = showAll ? list : list.slice(0, PAGE);
  const filtered = filter !== 'all' || query.trim() !== '';

  let body;
  if (state === 'loading') body = <div className="empty">불러오는 중…</div>;
  else if (state === 'error')
    body = <div className="empty">data/postings.json을 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.</div>;
  else if (!list.length) body = <div className="empty">{filtered ? '조건에 맞는 공고가 없어요' : '마감 전인 공고가 없어요'}</div>;
  else
    body = (
      <>
        {shown.map((p) => (
          <PostItem key={p.id} p={p} apps={apps} now={now} />
        ))}
        {list.length > PAGE && (
          <button className="btn secondary small more" type="button" onClick={() => setShowAll((v) => !v)}>
            {showAll ? '접기' : `더보기 (${list.length - PAGE}건)`}
          </button>
        )}
      </>
    );

  return (
    <section className="card a-posts" aria-labelledby="poTitle">
      <div className="card-head">
        <h2 id="poTitle">오늘의 채용공고</h2>
        <span className="meta">마감 빠른 순</span>
      </div>
      <div className="radar-meta">
        {radar?.lastRun ? `${fmtStamp(radar.lastRun)} 기준 스냅샷` : '매일 오전 9:48에 채용 사이트에서 모아요'}
      </div>
      <SearchBox
        value={query}
        onChange={(v) => {
          setQuery(v);
          setShowAll(false);
        }}
      />
      <FilterChips value={filter} onChange={setFilter} />
      <div className="posts">{body}</div>
    </section>
  );
}
