// CLAUDE.md §3 데이터 구조를 그대로 옮긴 타입

export type Fit = '높음' | '보통' | '낮음';

/** 채용공고 (data/postings.json 한 항목) */
export interface Posting {
  /** `출처-공고번호` 형식의 고유 ID */
  id: string;
  company: string;
  title: string;
  /** 정규직 / 계약직 / 채용연계형 인턴 / 인턴 */
  kind: string;
  /** 신입 / 경력 / 신입·경력 / 경력무관 */
  career: string;
  fit: Fit;
  /** ISO 8601 (+09:00). 상시채용이면 null */
  deadline: string | null;
  /** 원문 공고 주소(https). 직접 추가한 공고처럼 원문이 없으면 null */
  url: string | null;
  source: string;
  isNew: boolean;
  sample: boolean;
}

/** 수집 메타 (data/radar.json) */
export interface Radar {
  /** 마지막 수집 완료 시각 (UTC ISO) */
  lastRun: string;
  source: string;
}

export type StageKey =
  | 'review'
  | 'writing'
  | 'submitted'
  | 'doc_pass'
  | 'test'
  | 'interview'
  | 'offer'
  | 'rejected'
  | 'dropped';

export type StageGroup = 'todo' | 'wait' | 'end';

export interface Stage {
  k: StageKey;
  label: string;
  /** 전형 진행 칸 수. 종료(불합격·포기)는 -1 */
  step: number;
  grp: StageGroup;
  cls: string;
}

export type AppEventType = 'aitest' | 'test' | 'interview' | 'result' | 'etc';

export interface AppEvent {
  id: string;
  type: AppEventType;
  title: string;
  start: string | null;
  end: string | null;
  url: string | null;
  note: string;
  done: boolean;
}

/** 지원 기록. ⚠️ 개인 데이터라 이 저장소에는 커밋하지 않음 (§3.3) */
export interface Application {
  id: string;
  company: string;
  role: string;
  status: StageKey;
  deadline: string | null;
  submittedAt?: string | null;
  updatedAt?: string | null;
  kind?: string;
  events?: AppEvent[];
  posting?: { url?: string | null; location?: string; process?: string; questions?: string[] };
  fromPost?: string;
  note?: string;
  alert?: string | null;
  mailUrl?: string;
}

export type Theme = 'light' | 'dark';
