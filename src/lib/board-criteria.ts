import type { Posting } from '../types';
import { dayNum, dday, toDate } from './date';

export const CAREERS = ['신입', '경력', '신입·경력', '경력무관'] as const;
export const KINDS = ['정규직', '계약직', '인턴', '채용연계형 인턴'] as const;
export const DEADLINES = [
  { value: 'recorded', label: '기록된 마감 전' },
  { value: 'today', label: '기록상 오늘 마감' },
  { value: 'tomorrow', label: '기록상 내일 마감' },
] as const;
type Career = typeof CAREERS[number];
type Kind = typeof KINDS[number];
type Deadline = typeof DEADLINES[number]['value'];

export interface BoardCriteria {
  career: Career | '';
  kind: Kind | '';
  deadline: Deadline | '';
  terms: string[];
  pending: string[];
}

export const EMPTY_CRITERIA: BoardCriteria = { career: '', kind: '', deadline: '', terms: [], pending: [] };
export const hasCriteria = (value: BoardCriteria): boolean =>
  !!(value.career || value.kind || value.deadline || value.terms.length || value.pending.length);

const compact = (value: string) => value.normalize('NFKC').toLowerCase();
const pendingRules: readonly [string, RegExp][] = [
  ['근무지·근무 방식', /근무지|위치|재택|원격|리모트|하이브리드|출근|서울|경기|인천|부산|대전|대구|울산|광주|세종|제주|강남|송파|강서|영등포|판교|분당|성동|마포|종로|수도권/],
  ['연봉·급여', /연봉|급여|만원|만\s*원|월급|보상|페이/],
  ['기술 필수·실제 업무', /필수|우대|실무에서|실제.{0,8}(?:사용|업무)|사용하는|쓰는|기술\s*스택|업무\s*내용/],
  ['세부 자격·전환 조건', /\d+\s*(?:개월|년|주)(?!간격)|전환\s*(?:율|보장)|자격증|학력|전공|학사|석사|박사|비전공/],
  ['제외·선택 조건', /제외|아닌|아니|않는|말고|빼고|또는|이상|이하|미만|초과|[a-z0-9가-힣]\s*\/\s*[a-z0-9가-힣]/i],
];

const literalWords = (value: string) => compact(value).match(/[a-z0-9]+(?:[.+#-][a-z0-9+#.]*)*|[가-힣]{2,}/g) ?? [];
const aliases: Readonly<Record<string, readonly string[]>> = {
  '백엔드': ['백엔드', 'backend', 'back-end', 'back end'],
  '프론트엔드': ['프론트엔드', '프런트엔드', 'frontend', 'front-end', 'front end'],
  '풀스택': ['풀스택', 'fullstack', 'full-stack', 'full stack'],
  react: ['react', 'react.js', 'reactjs', '리액트', '리엑트'],
  'node.js': ['node.js', 'nodejs', 'node', '노드'],
  typescript: ['typescript', '타입스크립트'],
};
const canonical = (word: string) => Object.entries(aliases).find(([, group]) => group.includes(word))?.[0] ?? word;
const wordBoundary = (value: string) => value.replace(/[.*+?^$(){}|[\]\\]/g, '\\$&');
function matchesTerm(title: string, token: string): boolean {
  return (aliases[token] ?? [token]).some(word => /^[a-z0-9]/.test(word)
    ? new RegExp('(?<![a-z0-9])' + wordBoundary(word) + '(?![a-z0-9])').test(title)
    : title.includes(word));
}

/** 보드에 없는 조건을 무시하지 않아요. 사용자가 확인 불가 조건을 제거하기 전에는 결과를 숨겨요. */
export function parseBoardCriteria(input: string): BoardCriteria {
  const normalized = compact(input).trim();
  const pending = pendingRules.filter(([, pattern]) => pattern.test(normalized)).map(([label]) => label);
  let text = normalized;
  const find = <T extends string>(pairs: readonly [T, RegExp][], field: string): T | '' => {
    const found: T[] = [];
    for (const [value, pattern] of pairs) {
      if (text.search(pattern) >= 0) {
        found.push(value);
        text = text.replace(pattern, ' ');
      }
    }
    if (found.length > 1) pending.push(field);
    return found.length === 1 ? found[0]! : '';
  };
  const career = find<Career>([
    ['신입·경력', /신입\s*[·ㆍ&]\s*경력/g], ['경력무관', /경력\s*무관/g],
    ['신입', /신입(?:으로|이|만|도|의)?/g], ['경력', /경력(?:직|으로|만|도|의)?/g],
  ], '복수 경력 분류');
  const kind = find<Kind>([
    ['채용연계형 인턴', /(?:채용\s*연계형?|(?:정규직\s*)?전환형)\s*인턴/g],
    ['정규직', /정규직/g], ['계약직', /계약직/g], ['인턴', /인턴/g],
  ], '복수 고용 형태');
  const deadline = find<Deadline>([
    ['today', /오늘\s*마감(?:인)?/g], ['tomorrow', /내일\s*마감(?:인)?/g],
    ['recorded', /마감\s*전(?:인)?/g],
  ], '복수 마감 조건');
  if (/오늘\s*마감\s*된|마감\s*지난|접수\s*종료/.test(normalized) || /오늘|내일|모레|이번\s*주|마감|접수\s*중|\d+\s*시/.test(text)) pending.push('접수 상태·세부 시각');
  // Only discard conversational wording, not the requested conditions.
  text = text.replace(/지원\s*(?:할\s*수\s*있는|가능한)|알려\s*줘(?:요)?|추천해\s*줘(?:요)?|찾아\s*줘(?:요)?|공고(?:만|를|가|는|는요)?|있는\s*곳|찾기/g, ' ');
  const rawTerms = [...new Set(literalWords(text).map(canonical))];
  if (rawTerms.length > 6) pending.push('제목 키워드 6개 초과');
  if (normalized && !career && !kind && !deadline && !rawTerms.length && !pending.length) pending.push('검색 조건 미확인');
  // Discard interpretations that include unknown conditions. The user must revise and resubmit them.
  return {career, kind, deadline, terms: pending.length ? [] : rawTerms, pending: [...new Set(pending)]};
}

/** 시간대·시각이 없는 마감일은 분 단위 조건을 충족한 것으로 간주하지 않아요. */
export function confirmedDeadline(deadline: string | null): Date | null {
  if (!deadline) return null;
  const parts = /^(\d{4})-(\d{2})-(\d{2})T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/.exec(deadline);
  if (!parts) return null;
  const [, year, month, day] = parts;
  const normalized = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  if (normalized.getUTCFullYear() !== Number(year) || normalized.getUTCMonth() + 1 !== Number(month) ||
      normalized.getUTCDate() !== Number(day)) return null;
  return toDate(deadline);
}

export function filterBoardCriteria(posts: Posting[], value: BoardCriteria, now: Date): Posting[] {
  if (value.pending.length) return [];
  return posts.filter(post => {
    if (post.sample || dday(post.deadline, now)?.past) return false;
    if (value.career && value.career !== post.career) return false;
    if (value.kind && value.kind !== post.kind) return false;
    const title = compact(post.title);
    if (value.terms.some(term => !matchesTerm(title, term))) return false;
    if (value.deadline) {
      const date = confirmedDeadline(post.deadline);
      if (!date || date <= now) return false;
      if (value.deadline === 'today' && dayNum(date) !== dayNum(now)) return false;
      if (value.deadline === 'tomorrow' && dayNum(date) !== dayNum(now) + 1) return false;
    }
    return true;
  });
}
