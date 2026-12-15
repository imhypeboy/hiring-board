export const EXPERIMENT_PATH = '/evidence-search';
export const SEARCH_API = '/api/evidence-search';
export const MAX_QUERY = 160;
export const MAX_REQUEST_BYTES = 4096;

export const EXAMPLES = [
  '강남구의 신입 전환형 인턴은?',
  'React가 필수인 곳은?',
  'React로 고객 화면을 만드는 곳은?',
  '오늘 밤 9시에도 지원 가능한 곳은?',
  '주 3일 이상 재택이 보장되는 곳은?',
] as const;

export const FILTER_VALUES = {
  location: ['강남구', '성동구', '서울'],
  career: ['신입'],
  conversion: [true],
  skill_required: ['React', 'TypeScript'],
  skill_customer: ['React', 'TypeScript'],
  remote_min: [1, 2, 3, 4, 5, 6, 7],
} as const;

export type FilterField = keyof typeof FILTER_VALUES;
export type FilterValue = (typeof FILTER_VALUES)[FilterField][number];
export type Filters = Partial<Record<FilterField, FilterValue>>;
export type FactField = FilterField | 'deadline' | 'status';
export type FactValue = string | number | boolean | readonly string[];
export type Evidence = {field: FactField | 'keyword'; section: string; quote: string};
export type Condition = {field: FilterField; label: string; value: FilterValue};
export const EXCLUSION_LABELS = {
  closed: '조기 종료',
  expired: '판정 시각에 마감',
  unknown_state: '접수 상태 미확인',
  unknown_deadline: '마감 시각 미확인',
  unverified_condition: '조건 근거 미확인',
  condition_not_met: '조건 불일치',
  keyword_unmatched: '키워드 불일치',
} as const;
export type Exclusion = keyof typeof EXCLUSION_LABELS;
export interface ResultCard {
  id: string;
  company: string;
  title: string;
  sourceUrl: string;
  checkedAt: string;
  deadlineAt: string;
  evidence: Evidence[];
}
export interface SearchResponse {
  dataset: 'fictional';
  snapshotAt: string;
  demoClock: string;
  evaluatedAt: string;
  conditions: Condition[];
  status: 'matched' | 'not_verified' | 'unsupported';
  warnings: string[];
  excluded: Partial<Record<Exclusion, number>>;
  results: ResultCard[];
}

export function formatKst(iso: string): string {
  return iso.replace('T', ' ').replace(/:00\+09:00$/, ' KST').replace(/\+09:00$/, ' KST');
}
