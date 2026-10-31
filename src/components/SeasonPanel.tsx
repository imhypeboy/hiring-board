import { WD, fmtToday } from '../lib/date';
import { headline, type RailDay } from '../lib/rail';
import { SOON } from '../lib/stages';

const MAX_BARS = 6;

interface Props {
  now: Date;
  days: RailDay[];
  ready: boolean;
  soonCount: number;
  highFit: number | null;
}

function Headline({ days, ready }: { days: RailDay[]; ready: boolean }) {
  if (!ready) return <>마감 일정을 불러오고 있어요</>;
  const h = headline(days);
  if (h.kind === 'soon')
    return (
      <>
        3일 안에 <em className="num">{h.n}건</em>이 마감돼요
      </>
    );
  if (h.kind === 'week')
    return (
      <>
        이번 주 마감 <em className="num">{h.n}건</em>, 급한 건 없어요
      </>
    );
  return <>2주 안에 잡힌 마감이 없어요</>;
}

function StatTiles({ soonCount, highFit, ready }: { soonCount: number; highFit: number | null; ready: boolean }) {
  return (
    <div className="stats" aria-label="요약">
      <div className={`stat ai${soonCount > 0 ? ' hot' : ''}`}>
        <span className="k">3일 내 마감</span>
        <span className="v num">
          <span>{ready ? soonCount : '–'}</span>
          <small>건</small>
        </span>
      </div>
      <div className="stat">
        <span className="k">적합 공고</span>
        <span className="v num">
          <span>{highFit ?? '–'}</span>
          <small>건</small>
        </span>
      </div>
    </div>
  );
}

function SeasonRail({ days }: { days: RailDay[] }) {
  return (
    <div className="rail-wrap">
      <div className="rail" role="list" aria-label="앞으로 14일의 마감과 일정">
        {days.map((c) => {
          const { i, date: p } = c;
          const n = c.post + c.app;
          const hot = i <= SOON;
          const label = `${p.m}월 ${p.d}일 ${WD[p.w]}요일${i === 0 ? ' 오늘' : ''}, 공고 마감 ${c.post}건, 내 일정 ${c.app}건`;
          return (
            <div
              key={i}
              className={`rday${i === 0 ? ' today' : ''}${p.w === 0 || p.w === 6 ? ' wk' : ''}`}
              role="listitem"
              aria-label={label}
            >
              <span className="dw">{i === 0 ? '오늘' : WD[p.w]}</span>
              <span className="dn num">{p.d}</span>
              <span className="bars" aria-hidden="true">
                {Array.from({ length: Math.min(n, MAX_BARS) }, (_, k) => (
                  <i
                    key={k}
                    className={k < c.app ? 'a' : hot ? 'h' : ''}
                    style={{ animationDelay: `${i * 25 + k * 20}ms` }}
                  />
                ))}
                {n > MAX_BARS && <i className="more" />}
              </span>
              <span className={`dc num${n ? '' : ' zero'}`} aria-hidden="true">
                {n || '·'}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function SeasonPanel({ now, days, ready, soonCount, highFit }: Props) {
  return (
    <section className="hero" aria-labelledby="heroLine">
      <div className="hero-head">
        <div>
          <div className="date num">{fmtToday(now)}</div>
          <h2 className="hero-line" id="heroLine">
            <Headline days={days} ready={ready} />
          </h2>
        </div>
        <StatTiles soonCount={soonCount} highFit={highFit} ready={ready} />
      </div>
      <SeasonRail days={days} />
      <div className="legend" aria-hidden="true">
        <span>
          <i className="h" />
          3일 안 마감
        </span>
        <span>
          <i />
          공고 마감
        </span>
        <span>
          <i className="a" />내 지원 일정
        </span>
      </div>
    </section>
  );
}
