import { WD, fmtToday } from '../lib/date';
import { headline, type RailDay } from '../lib/rail';
import { SOON } from '../lib/stages';

const MAX_BARS = 6;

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

/** 첫 화면의 답: 오늘 날짜와 "3일 안에 N건". 패널로 감싸지 않고 페이지 위에 바로 둬요 */
export function Hero({ now, days, ready, highFit }: { now: Date; days: RailDay[]; ready: boolean; highFit: number | null }) {
  return (
    <section className="hero" aria-labelledby="heroLine">
      <p className="hero-date">
        2026 하반기 신입 공채 · <span className="num">{fmtToday(now)}</span>
      </p>
      <h2 className="hero-line" id="heroLine">
        <Headline days={days} ready={ready} />
      </h2>
      {highFit !== null && <p className="hero-sub">적합도 높은 공고 {highFit}건을 마감 순으로 모았어요</p>}
    </section>
  );
}

/** 앞으로 14일 마감 흐름. 3일 안은 진하게, 그 뒤는 옅게 (색 대신 진하기로 구분) */
export function DeadlineRail({ days }: { days: RailDay[] }) {
  const hasApps = days.some((d) => d.app > 0);
  return (
    <section className="section" aria-labelledby="railTitle">
      <div className="section-head">
        <h2 id="railTitle">2주 마감 흐름</h2>
      </div>
      <div className="tile rail-tile">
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
      </div>
    </section>
  );
}
