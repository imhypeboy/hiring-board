import { dayNum, WD, fmtToday } from '../lib/date';
import { headline, type RailDay } from '../lib/rail';
import { SOON } from '../lib/stages';
import type { LoadState } from '../hooks/useBoardData';

export function Hero({ now, days, state, onSoon }: {
  now: Date; days: RailDay[]; state: LoadState; onSoon: () => void;
}) {
  const h = headline(days);
  const end = days[SOON]!.date;
  return (
    <section className="hero" aria-labelledby="heroLine">
      <p className="hero-date">신입 · IT 채용공고　{fmtToday(now)}</p>
      <h2 className="hero-line" id="heroLine">
        {state === 'error' ? '마감 일정을 확인할 수 없어요'
          : state === 'loading' ? '마감 일정을 불러오고 있어요'
          : h.kind === 'none' ? '2주 안에 잡힌 마감이 없어요'
          : <>{h.kind === 'soon' ? `${end.m}월 ${end.d}일까지` : h.kind === 'week' ? '7일 안에' : '2주 안에'} <em className="num">{h.n}건</em>이 마감돼요</>}
      </h2>
      {state === 'ready' && h.kind === 'soon' && (
        <div className="hero-sub">
          <span>오늘 {days[0]!.post}건 · 내일 {days[1]!.post}건</span>
          <button type="button" onClick={onSoon}>임박 {h.n}건 모두 보기</button>
        </div>
      )}
    </section>
  );
}

export function DeadlineRail({days, now, onDay}: {
  days: RailDay[]; now: Date; onDay: (day: number) => void;
}) {
  return (
    <section className="tile rail-tile" aria-labelledby="railTitle">
      <div className="section-head">
        <h2 id="railTitle">2주 마감 일정</h2>
        <span className="section-meta">날짜별 공고 보기</span>
      </div>
      <div className="rail">
        {days.map(({i, date, post}) => (
          <button key={i} className={`rday${i === 0 ? ' today' : ''}`} type="button"
            aria-label={`${date.m}월 ${date.d}일 ${WD[date.w]}요일 마감 ${post}건`}
            disabled={!post} onClick={() => onDay(dayNum(now) + i)}>
            <span className="dw">{i === 0 ? '오늘' : WD[date.w]}</span>
            <span className="dn num">{date.d}</span>
            <span className="dc num">{post || '–'}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
