'use client';

import Link from 'next/link';
import {useRef, useState, type FormEvent} from 'react';
import {EXAMPLES, EXCLUSION_LABELS, formatKst, MAX_QUERY, SEARCH_API, type Exclusion,
  type ResultCard, type SearchResponse} from '../../lib/evidence-search/model';
import styles from './styles.module.css';

function Card({job}: {job: ResultCard}) {
  return (
    <article className={styles.card} aria-label={job.title}>
      <div className={styles.cardHead}>
        <div><p>{job.company}</p><h3>{job.title}</h3></div>
        <span className={styles.badge}>가상 공고</span>
      </div>
      <p className={styles.meta}>가상 접수 종료 {formatKst(job.deadlineAt)}</p>
      <ul className={styles.evidence}>
        {job.evidence.map((entry, index) => <li key={entry.field + ':' + index}>
          <strong>{entry.section}</strong> <q>{entry.quote}</q>
        </li>)}
      </ul>
      <Link href={job.sourceUrl} prefetch={false} className={styles.link}>가상 공고 원문 보기</Link>
      <p className={styles.meta}>자료 확인 {formatKst(job.checkedAt)}</p>
    </article>
  );
}

export function SearchPanel({initialClock}: {initialClock: string}) {
  const [query, setQuery] = useState('');
  const [data, setData] = useState<SearchResponse | null>(null);
  const [status, setStatus] = useState<'ready' | 'loading' | 'error'>('ready');
  const running = useRef(false);

  async function run(question: string) {
    const trimmed = question.trim();
    if (!trimmed || running.current) return;
    running.current = true;
    setStatus('loading');
    setData(null);
    try {
      const response = await fetch(SEARCH_API, {
        method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({query: trimmed}),
      });
      if (!response.ok) throw new Error('검색 실패');
      const result = await response.json() as SearchResponse;
      if (result.dataset !== 'fictional') throw new Error('가상 데이터가 아닙니다.');
      setData(result);
      setStatus('ready');
    } catch {
      setStatus('error');
    } finally {
      running.current = false;
    }
  }
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void run(query);
  }
  const busy = status === 'loading';
  const exclusions = data && Object.entries(data.excluded).map(([reason, count]) =>
    EXCLUSION_LABELS[reason as Exclusion] + ' ' + count + '건').join(', ');
  const message = busy ? '가상 공고의 근거를 확인하고 있어요.'
    : status === 'error' ? '검색 결과를 받지 못했어요. 잠시 뒤 다시 시도해 주세요.'
    : !data ? '예시를 선택하거나 직접 질문해 보세요.'
    : data.status === 'unsupported' ? data.warnings.join(' ')
    : data.status === 'not_verified' ? '조건을 확인할 수 있는 공고가 없어요. 조건을 임의로 완화하지 않았어요.'
    : '근거 확인 ' + data.results.length + '건';

  return (
    <>
      <section className={styles.formPane} aria-label="가상 공고 검색">
        <form onSubmit={onSubmit} aria-busy={busy}>
          <label className={styles.label} htmlFor="evidence-question">채용 질문</label>
          <div className={styles.inputRow}>
            <input className={styles.input} id="evidence-question" value={query}
              onChange={event => setQuery(event.target.value)} maxLength={MAX_QUERY}
              required disabled={busy} autoComplete="off" placeholder="예: React가 필수인 곳은?" />
            <button className="btn ai" type="submit" disabled={busy}>근거 검색</button>
          </div>
        </form>
        <div className={styles.examples} role="group" aria-label="예시 질문">
          {EXAMPLES.map(example => <button className="btn secondary small" type="button" key={example}
            disabled={busy} onClick={() => { setQuery(example); void run(example); }}>{example}</button>)}
        </div>
      </section>
      <section className={styles.results} aria-labelledby="evidence-result-title">
        <div className="section-head">
          <h2 id="evidence-result-title">검색 결과</h2>
          <p className={styles.meta}>가상 판정 시각 {data ? formatKst(data.evaluatedAt) : initialClock}</p>
        </div>
        {data && data.evaluatedAt > data.demoClock &&
          <p className={styles.meta}>정해진 마감으로 판정한 예시예요. 그때까지 조기 종료되지 않았다고 가정해요.</p>}
        {data && data.conditions.length > 0 && <ul className={styles.conditions} aria-label="적용한 조건">
          {data.conditions.map(condition => <li className={styles.badge} key={condition.field}>
            {condition.label}: {condition.value === true ? '전환 평가형 인턴' : String(condition.value)}
          </li>)}
        </ul>}
        <p className={styles.notice} role="status" aria-live="polite">{message}{exclusions && <> · 제외: {exclusions}</>}</p>
        {!!data?.results.length && <div className={styles.cards}>{data.results.map(job => <Card key={job.id} job={job} />)}</div>}
      </section>
    </>
  );
}
