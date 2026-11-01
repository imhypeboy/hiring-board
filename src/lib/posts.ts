import type { Application, Fit, Posting } from '../types';
import { dday, timeOrInf } from './date';

export type PostFilter = 'all' | 'fresh' | 'high' | 'new' | 'intern' | 'public';

export const POST_FILTERS: { key: PostFilter; label: string }[] = [
  { key: 'all', label: '전체' },
  { key: 'fresh', label: '새로 들어온' },
  { key: 'high', label: '적합도 높음' },
  { key: 'new', label: '신입' },
  { key: 'intern', label: '인턴' },
  { key: 'public', label: '공공기관' },
];

/** 처음에 보여 줄 공고 수 (나머지는 "더보기") */
export const PAGE = 6;

const FIT_RANK: Record<Fit, number> = { 높음: 0, 보통: 1, 낮음: 2 };
export const fitRank = (f: string | undefined) => (f && f in FIT_RANK ? FIT_RANK[f as Fit] : 3);

/** 마감 전이거나 상시인 공고 */
export function isLive(p: Posting, now: Date): boolean {
  const d = dday(p.deadline, now);
  return !d || !d.past;
}

/** 필터·검색 후 마감 빠른 순(상시는 뒤), 같으면 적합도 순 */
export function selectPosts(posts: Posting[], filter: PostFilter, query: string, now: Date): Posting[] {
  const q = query.trim().toLowerCase();
  let list = posts.filter((p) => isLive(p, now));
  if (filter === 'fresh') list = list.filter((p) => p.isNew);
  if (filter === 'high') list = list.filter((p) => p.fit === '높음');
  if (filter === 'new') list = list.filter((p) => /신입/.test(String(p.career ?? '')));
  if (filter === 'public') list = list.filter((p) => p.source === '알리오');
  if (filter === 'intern') list = list.filter((p) => /인턴/.test(String(p.kind ?? '') + String(p.title ?? '')));
  if (q) list = list.filter((p) => `${p.company ?? ''} ${p.title ?? ''}`.toLowerCase().includes(q));
  return list.sort((x, y) => timeOrInf(x.deadline) - timeOrInf(y.deadline) || fitRank(x.fit) - fitRank(y.fit));
}

export const countHighFit = (posts: Posting[], now: Date) =>
  posts.filter((p) => p.fit === '높음' && isLive(p, now)).length;

/** 회사명 비교용: 공백·괄호·㈜·(주) 제거 */
export const normCompany = (s: string) => String(s).replace(/\s|\(.*?\)|㈜|\(주\)/g, '');

/** 이미 지원한 회사인지 (공고에서 바로 추가한 건 제외) */
export function alreadyApplied(p: Posting, apps: Application[]): boolean {
  if (apps.some((a) => a.fromPost === p.id)) return false;
  const pn = normCompany(p.company);
  return apps.some((a) => {
    const n = normCompany(a.company);
    return !!n && !!pn && (n.includes(pn) || pn.includes(n));
  });
}

/** 플로팅 카드용 요약: 마감 전인 새 공고 수와 그중 적합도 높은 수 */
export function summarizeFresh(posts: Posting[], now: Date): { count: number; highFit: number } {
  const fresh = posts.filter((p) => p.isNew && isLive(p, now));
  return { count: fresh.length, highFit: fresh.filter((p) => p.fit === '높음').length };
}
