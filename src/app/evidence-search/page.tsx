import type {Metadata} from 'next';
import Link from 'next/link';
import {formatKst} from '../../lib/evidence-search/model';
import {SNAPSHOT} from '../../lib/evidence-search/search';
import {SearchPanel} from './search-panel';
import styles from './styles.module.css';

export const metadata: Metadata = {
  title: '근거 검색 실험 | 공채 보드',
  description: '가상 공고만으로 근거 검색을 시연하는 화면. 실제 채용 공고가 아닙니다.',
};

export default function EvidenceSearchPage() {
  return (
    <main className={styles.main}>
      <Link href="/" prefetch={false} className={styles.link}>운영 공채 보드로 돌아가기</Link>
      <header className={styles.intro}>
        <span className={styles.badge}>실험 · 가상 공고</span>
        <h1>근거 검색 실험</h1>
        <p>근무지와 지원 요건을 묻고, 어떤 문장을 근거로 공고가 나왔는지 확인해 보세요.</p>
        <p className={styles.note}>직접 작성한 가상 공고 {SNAPSHOT.count}개만 검색해요. 실제 채용이나 지원과는 관계없어요.</p>
      </header>
      <SearchPanel initialClock={formatKst(SNAPSHOT.demoClock)} />
    </main>
  );
}
