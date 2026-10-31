import { WD, fmtToday } from '../lib/date';
import { headline, type RailDay } from '../lib/rail';
import { SOON } from '../lib/stages';

const MAX_BARS = 6;

interface Props {
  now: Date;
  days: RailDay[];
  ready: boolean;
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

export function SeasonPanel({ now, days, ready, highFit }: Props) {
  // 실제로 화면에 나오는 것만 범례에 적어요 (정적 데모에는 내 일정이 없음)
  const hasApps = days.some((d) => d.app > 0);
  return (
    <section className="hero" aria-labelledby="heroLine">
      <div>
        <div className="date num">{fmtToday(now)}</div>
        <h2 className="hero-line" id="heroLine">
          <Headline days={days} ready={ready} />
        </h2>
        {highFit !== null && <p className="hero-sub">적합도 높은 공고 {highFit}건</p>}
      </div>
      <SeasonRail days={days} />
      <div className="legend" aria-hidden="true">
        <span>
          <i className="h" />
          3일 안 마감
        </span>
        <span>
          <i />
          그 뒤 마감
        </span>
        {hasApps && (
          <span>
            <i className="a" />내 지원 일정
          </span>
        )}
      </div>
    </section>
  );
}
