import { Hero, DeadlineRail } from "./SeasonPanel";
import { AgendaList } from "./AgendaList";
import { useToast } from "./Toast";
import type { RailDay } from "../lib/rail";
import type { AgendaSplit } from "../lib/agenda";
import { explore, facets, initial, parseSearch, searchHash, scopes, type Search } from "../lib/explore";
import { useMemo, useState, useEffect, useRef } from 'react';
import type { LoadState } from '../hooks/useBoardData';
import type { Application, Posting } from '../types';
import { dday, fmtDate, DAY_MS } from '../lib/date';
import { sourceNotices, sourceStamp, type SourceLoad } from '../lib/sources';
import { POST_FILTERS, PAGE, alreadyApplied, summarizeFresh } from '../lib/posts';
import { EXTERNAL, safeUrl } from '../lib/safe';
import { SearchIcon } from './Icons';
import { BoardCriteria } from './BoardCriteria';
import { confirmedDeadline, EMPTY_CRITERIA, filterBoardCriteria, hasCriteria, type BoardCriteria as Criteria } from '../lib/board-criteria';

interface Props {
  posts: Posting[];
  apps: Application[];
  sources: SourceLoad[];
  state: LoadState;
  onReload: () => void;
  now: Date;
  days: RailDay[];
  split: AgendaSplit;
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

const storageKey = 'board.saved.v1';
const labels = Object.fromEntries(POST_FILTERS.map(f => [f.key, f.label]));

function PostCard({p, apps, now, saved, toggle, criteriaActive}: {
  p: Posting; apps: Application[]; now: Date; saved: boolean; toggle: () => void; criteriaActive: boolean;
}) {
  const deadline = criteriaActive ? confirmedDeadline(p.deadline) : p.deadline;
  const dd = dday(deadline, now);
  const url = p.sample ? null : safeUrl(p.url);
  const meta = [p.source, p.kind, p.career].filter(Boolean).join(' · ');
  const body = <>
    <span className="pcard-co">{p.company}</span>
    <span className="pcard-title">{p.title}</span>
    <span className="pcard-meta">
      {p.isNew && <b className="pcard-new">신규 · </b>}{meta}
      {alreadyApplied(p, apps) && <span className="pcard-applied"> · 이미 지원한 회사</span>}
    </span>
    <span className="pcard-foot">
      <span className="pcard-dd num">
        <b className={dd && dd.diff <= 1 ? 'hot' : ''}>{dd?.diff === 0 ? '오늘 마감' : dd?.txt ?? (criteriaActive ? '마감 미확인' : '상시')}</b>
        {dd && <span>{fmtDate(deadline)}</span>}
      </span>
      {url && <span className="pcard-open">원문 보기</span>}
    </span>
  </>;
  return (
    <article className="posting">
      {url ? <a className="pcard" href={url} {...EXTERNAL}>{body}</a> : <div className="pcard">{body}</div>}
      <button type="button" className="bookmark" aria-label={p.company + ' ' + p.title + ' 저장'} aria-pressed={saved} onClick={toggle}>
        <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill={saved ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
          <path d="M5 5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16l-7-4-7 4z" />
        </svg>
      </button>
    </article>
  );
}

export function PostFeed({ posts, apps, sources, state, now, days, split, onReload }: Props) {
  const [search, setSearch] = useState(initial);
  const [saved, setSaved] = useState(new Set<string>());
  const [expanded, setExpanded] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [criteria, setCriteria] = useState<Criteria>(EMPTY_CRITERIA);
  const [conditionsOpen, setConditionsOpen] = useState(false);
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('search') === 'conditions') setConditionsOpen(true);
  }, []);
  function changeCriteria(next: Criteria) {
    setCriteria(next);
    setShowAll(false);
  }
  const tools = useRef<HTMLDivElement>(null);
  const toast = useToast();
  useEffect(() => {
    const read = () => {
      setSearch(parseSearch(location.hash));
      setShowAll(false);
      setExpanded(false);
    };
    read();
    window.addEventListener('hashchange', read);
    try {
      const ids: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
      if (Array.isArray(ids)) setSaved(new Set(ids.filter(id => typeof id === 'string')));
    } catch { /* 저장소가 차단돼도 검색할 수 있어요 */ }
    return () => window.removeEventListener('hashchange', read);
  }, []);
  function toggle(id: string) {
    const next = new Set(saved);
    if (!next.delete(id)) next.add(id);
    setSaved(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify([...next]));
      toast(next.has(id) ? '이 브라우저에 저장했어요' : '저장을 해제했어요');
    } catch { toast('저장소가 차단돼 이 화면에서만 유지돼요'); }
  }
  function update(next: Search, jump = false) {
    setSearch(next);
    setShowAll(false);
    const hash = searchHash(next);
    try {
      history.replaceState(history.state, '', location.pathname + location.search + (hash ? '#' + hash : ''));
    } catch { /* 브라우저의 주소 변경 횟수 제한 */ }
    if (jump) {
      setExpanded(false);
      tools.current?.focus({ preventScroll: true });
      tools.current?.scrollIntoView({block: 'start'});
    }
  }
  const { q, filters, day, scope } = search;
  const criteriaActive = hasCriteria(criteria);
  const ordinary = useMemo(() => explore(posts, search, saved, now), [posts, search, saved, now]);
  const list = useMemo(() => criteriaActive ? filterBoardCriteria(ordinary, criteria, now) : ordinary, [ordinary, criteria, criteriaActive, now]);
  const shown = showAll ? list : list.slice(0, PAGE);
  const filtered = scope !== 'all' || !!q.trim() || !!filters.length || day !== null;
  const notices = sourceNotices(sources, now);
  const onDay = (day: number) => update({...initial, day}, true);
  const names = {all: '전체', fresh: '신규 ' + summarizeFresh(posts, now).count, soon: '마감 임박', saved: '저장'};
  if (state !== 'ready') return <>
    <Hero now={now} days={days} state={state} onSoon={() => {}} />
    {state === 'error' && <div className="feed-notice" role="alert">공고를 불러오지 못했어요.
      <button type="button" className="feed-retry" onClick={onReload}>다시 시도</button>
    </div>}
  </>;
  return <>
    <Hero now={now} days={days} state={state} onSoon={() => update({...initial, scope:'soon'}, true)} />
    {notices.length > 0 && <div className="feed-notice" role="status">
      {notices.map(n => <p key={n}>{n}</p>)}
      {sources.some(s => !s.ok) && <button type="button" className="feed-retry" onClick={onReload}>다시 시도</button>}
    </div>}
    <div className="feed-tools" ref={tools} tabIndex={-1}>
      <SearchBox value={q} onChange={q => update({...search,q})} />
      <div className="filters" role="group" aria-label="공고 보기">
        {scopes.map(s => <button type="button" className="fchip" key={s} aria-pressed={scope === s && day === null}
          onClick={() => {setExpanded(false); update({...initial, scope:s});}}>{names[s]}</button>)}
        <button type="button" className="fchip options" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          필터{filters.length ? ' ' + filters.length : ''}
        </button>
      </div>
      {(expanded || filters.length > 0 || day !== null) && <div className="filters facets" role="group" aria-label="상세 조건">
        {day !== null && <button className="fchip" type="button" aria-pressed="true" onClick={() => update({...search, day:null})}>{fmtDate(new Date(day * DAY_MS), false)} 마감 ×</button>}
        {facets.map(f => {
          const active = filters.includes(f);
          return (expanded || active) && <button className="fchip" type="button" key={f} aria-pressed={active}
            onClick={() => update({...search,filters:active ? filters.filter(v => v !== f) : [...filters,f]})}>{labels[f]}</button>;
        })}
      </div>}
    </div>
    <BoardCriteria value={criteria} onChange={changeCriteria} opened={conditionsOpen}
      onToggle={() => { setConditionsOpen(!conditionsOpen); if (conditionsOpen) changeCriteria(EMPTY_CRITERIA); }} />
    {!filtered && !criteriaActive && <div className="dashboard">
      <AgendaList split={split} now={now} onDay={onDay}/>
      <DeadlineRail days={days} now={now} onDay={onDay}/>
    </div>}
    <section className="section" aria-labelledby="poTitle">
      <div className="section-head">
        <h2 id="poTitle" aria-live="polite">{criteria.pending.length ? '조건 확인 필요' : (criteriaActive ? '조건 검색 결과' : filtered ? '검색 결과' : '채용공고') + ' ' + list.length + '건'}</h2>
        {filtered && <button type="button" className="feed-retry" onClick={() => {setExpanded(false); update(initial);}}>조건 초기화</button>}
        <span className="section-meta">{[sourceStamp(sources), '마감 빠른 순'].filter(Boolean).join(' · ')}</span>
      </div>
      {!list.length && <div className="empty">{criteria.pending.length ? '위에서 검색 조건을 수정해 주세요.' : criteriaActive ? '제목·분류가 일치하는 공고가 없어요. 키워드나 분류를 바꿔 보세요.' : scope === 'saved' && saved.size === 0 ? '공고의 북마크를 누르면 이 브라우저에 저장돼요' : filtered ? '조건에 맞는 공고가 없어요' : '마감 전인 공고가 없어요'}</div>}
      <div className="pgrid">
        {shown.map(p => <PostCard key={p.id} p={p} apps={apps} now={now} saved={saved.has(p.id)} toggle={() => toggle(p.id)} criteriaActive={criteriaActive}/>)}
      </div>
      {list.length > PAGE && <button className="feed-more" type="button" onClick={() => setShowAll(!showAll)} aria-expanded={showAll}>
        {showAll ? '접기' : list.length - PAGE + '건 더 보기'}
      </button>}
    </section>
  </>;
}
