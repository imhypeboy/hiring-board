import type {Metadata} from 'next';
import Link from 'next/link';
import {notFound} from 'next/navigation';
import {EXPERIMENT_PATH, formatKst} from '../../../../lib/evidence-search/model';
import {getSource} from '../../../../lib/evidence-search/search';
import styles from '../../styles.module.css';

export const metadata: Metadata = {title: '가상 공고 원문 | 공채 보드 근거 검색 실험'};

export default async function SourcePage({params}: {params: Promise<{id: string}>}) {
  const source = getSource((await params).id);
  if (!source) notFound();

  return (
    <main className={styles.main}>
      <Link href={EXPERIMENT_PATH} prefetch={false} className={styles.link}>근거 검색으로 돌아가기</Link>
      <header className={styles.intro}>
        <span className={styles.badge}>가상 공고 · 실제 지원 불가</span>
        <h1>{source.title}</h1>
        <p>{source.company} · {formatKst(source.checked_at)}</p>
      </header>
      {Object.entries(source.sections).map(([label, quote]) => <section className={styles.card} key={label}>
        <h2>{label}</h2><p>{quote}</p>
      </section>)}
    </main>
  );
}
