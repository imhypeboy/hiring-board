import {redirect} from 'next/navigation';

/** 이전 실험 링크를 실제 공고의 조건 검색 위치로 연결해요. */
export default function EvidenceSearchPage() {
  redirect('/?search=conditions');
}
