import data from './fixtures/postings.json';
import {EXPERIMENT_PATH, FILTER_VALUES, type Evidence, type Exclusion, type FactField, type FactValue,
  type FilterField, type Filters, type ResultCard, type SearchResponse} from './model';

const SECTION = {location: '근무지', career: '지원 자격', conversion: '고용 형태',
  skill_required: '필수 요건', skill_customer: '주요 업무', remote_min: '근무 방식',
  deadline: '접수 마감', status: '접수 상태'} satisfies Record<FactField, string>;
const LABEL: Record<FilterField, string> = {
  location: '실제 근무지', career: '지원 경력', conversion: '고용 형태',
  skill_required: '필수 기술', skill_customer: '고객 화면 업무 기술', remote_min: '최소 주간 재택일',
};

type TaggedFact = {section: string; quote: string; value: FactValue};
export interface Posting {
  id: string;
  title: string;
  company: string;
  checked_at: string;
  source: string;
  admission_state: string;
  facts: Partial<Record<FactField, TaggedFact>>;
  sections: Record<string, string | undefined>;
}
type Fixture = {dataset: string; as_of: string; snapshot_at: string; items: readonly Posting[]};

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
export function kstMillis(value: unknown): number | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+09:00$/.test(value)) return null;
  const instant = Date.parse(value);
  // Date.parse sometimes rolls invalid day numbers forward; require an exact round trip.
  return Number.isFinite(instant) && kstAt(instant) === value ? instant : null;
}

function kstAt(epoch: number): string {
  return new Date(epoch + KST_OFFSET_MS).toISOString().replace('.000Z', '+09:00');
}

export function checkFixture(fixture: Fixture) {
  const asOf = kstMillis(fixture.as_of);
  const snapshot = kstMillis(fixture.snapshot_at);
  if (fixture.dataset !== 'fictional' || asOf === null || snapshot === null || snapshot > asOf) {
    throw new Error('invalid fictional snapshot');
  }
  const ids = new Set<string>();
  for (const item of fixture.items) {
    const checked = kstMillis(item.checked_at);
    if (!/^demo-\d{2}$/.test(item.id) || ids.has(item.id) || item.source !== '직접 작성한 가상 공고' ||
        checked === null || checked > snapshot) throw new Error('invalid fictional posting');
    ids.add(item.id);
    for (const [field, tagged] of Object.entries(item.facts)) {
      if (!Object.prototype.hasOwnProperty.call(SECTION, field) || tagged.section !== SECTION[field as FactField] ||
          !tagged.quote.trim() || !item.sections[tagged.section]?.includes(tagged.quote)) {
        throw new Error('fictional posting lacks section evidence');
      }
    }
    if (item.admission_state !== item.facts.status?.value ||
        (item.facts.deadline && kstMillis(item.facts.deadline.value) === null)) {
      throw new Error('invalid fictional admission evidence');
    }
  }
  return asOf;
}

const CATALOG: Fixture = data;
const DEMO_CLOCK = checkFixture(CATALOG);
export const SNAPSHOT = {demoClock: CATALOG.as_of, count: CATALOG.items.length};

export function getSource(id: string): Posting | undefined {
  if (!/^demo-\d{2}$/.test(id)) return undefined;
  return CATALOG.items.find(item => item.id === id);
}

export function availability(job: Posting, when: number): 'open' | Exclusion {
  const state = job.facts.status?.value;
  if (state === 'closed') return 'closed';
  if (state !== 'open_confirmed') return 'unknown_state';
  const deadline = kstMillis(job.facts.deadline?.value);
  if (deadline === null) return 'unknown_deadline';
  // Fixture cutoff is exclusive: an application is not accepted at the specified second.
  return when < deadline ? 'open' : 'expired';
}

const TIME_PATTERN = /오늘\s*(오전|오후|밤)?\s*([0-9]{1,2})\s*시(?:\s*([0-9]{1,2})\s*분)?/;
const REMAINDER = [
  /오늘\s*(?:오전|오후|밤)?\s*[0-9]{1,2}\s*시(?:\s*[0-9]{1,2}\s*분)?/g,
  /주\s*[1-7]\s*일\s*이상|강남구?|성동구?|서울|신입(?:이|도)?/g,
  /전환\s*(?:형|평가)\s*인턴|고객\s*(?:화면|UI)|React|TypeScript/gi,
  /재택(?:이)?\s*(?:보장(?:되(?:는|나요)|해\s*주는))?|필수|지원(?:할\s*수\s*있는|\s*가능(?:한|해요)?)?/g,
  /만드는|만들어요|개발(?:하는|해요)?|있는지|있는|있나요|되는|인\s*곳(?:은|이)?|곳(?:은|이)?|공고|중|에서도|에도|에서|처럼|정확히|찾아\s*줘|알려\s*줘/g,
  /^[\s?!.,]*/g,
  /(?<=\s)(?:가|이|로|을|를|인|은|는|의)(?=\s|[?!.,]|$)/g,
];
const words = (text: string) => text.toLowerCase().match(/[a-z0-9][a-z0-9#+.]*|[가-힣]+/g) ?? [];
const entries = (filters: Filters) => Object.entries(filters) as [FilterField, NonNullable<Filters[FilterField]>][];

function parse(query: string) {
  const q = query.normalize('NFKC').trim();
  const filters: Filters = {};
  const warnings: string[] = [];
  let at: number | undefined;
  if (/제외|아닌|말고|또는|둘\s*중|빼고|이하|미만|이외/.test(q)) {
    return {filters, words: [], at, warnings: ['제외·선택 조건은 지원하지 않아요.']};
  }
  if (q.includes('강남') && q.includes('성동')) {
    return {filters, words: [], at, warnings: ['한 번에 구 하나의 근무지 조건을 지정해 주세요.']};
  }
  if (q.includes('강남')) filters.location = '강남구';
  else if (q.includes('성동')) filters.location = '성동구';
  else if (q.includes('서울')) filters.location = '서울';
  if (q.includes('신입')) filters.career = '신입';
  if (/전환\s*(형|평가)/.test(q) && q.includes('인턴')) filters.conversion = true;
  else if (q.includes('인턴')) warnings.push('전환형 인턴 외 인턴 조건은 아직 지원하지 않아요.');
  const techs = FILTER_VALUES.skill_required.filter(name =>
    new RegExp('(?<![\\p{L}\\p{N}_.])' + name + '(?![a-z0-9_.-])', 'iu').test(q));
  if (techs.length > 1) warnings.push('한 번에 기술 하나를 지정해 주세요.');
  const tech = techs.length === 1 ? techs[0] : undefined;
  if (tech && q.includes('필수')) filters.skill_required = tech;
  if (tech && q.includes('고객') && /화면|UI/.test(q)) filters.skill_customer = tech;
  if (!techs.length && q.includes('필수')) warnings.push('현재 필수 기술 검색은 React와 TypeScript만 지원해요.');
  if (q.includes('재택')) {
    const day = /주\s*([1-7])\s*일\s*이상/.exec(q)?.[1];
    if (day) filters.remote_min = Number(day) as Filters['remote_min'];
    else warnings.push('재택 일수는 ‘주 3일 이상 재택’처럼 입력해 주세요.');
  }
  const timed = TIME_PATTERN.exec(q);
  if (timed) {
    const [, period, hh, mm] = timed;
    const rawHour = Number(hh);
    const minute = Number(mm ?? '0');
    if (rawHour > 23 || minute > 59 || (period && (rawHour < 1 || rawHour > 12))) {
      warnings.push('유효한 시각을 입력해 주세요.');
    } else {
      const hour = period ? rawHour % 12 + (period === '오전' ? 0 : 12) : rawHour;
      const hhmm = [hour, minute].map(value => String(value).padStart(2, '0')).join(':');
      at = kstMillis(CATALOG.as_of.slice(0, 10) + 'T' + hhmm + ':00+09:00') ?? undefined;
      if (at !== undefined && at < DEMO_CLOCK) warnings.push('이미 지난 시각을 기준으로 접수를 판정할 수 없어요.');
    }
  } else if (/오늘|내일|모레|이번\s*주|마감|[0-9]\s*시/.test(q)) {
    warnings.push('지원 시각은 ‘오늘 밤 9시’처럼 입력해 주세요.');
  }
  if (/경력직|정규직(?!\s*전환)|계약직|판교|경기|비수도권|연봉|급여|우대|채용\s*전환율|보장\s*전환|조기\s*마감|서울\s*외/.test(q)) {
    warnings.push('이 조건을 판정할 규칙은 아직 없어요.');
  }
  const structured = entries(filters).length > 0 || at !== undefined;
  if (structured && words(REMAINDER.reduce((rest, pattern) => rest.replace(pattern, ' '), q)).length) {
    warnings.push('일부 표현을 검색 조건으로 해석하지 못했어요. 조건을 나눠 다시 입력해 주세요.');
  }
  return {filters, words: structured ? [] : [...new Set(words(q))], at, warnings};
}

function strictMatch(job: Posting, field: FilterField, target: NonNullable<Filters[FilterField]>) {
  const value = job.facts[field]?.value;
  if (field === 'remote_min') return typeof value === 'number' && typeof target === 'number' && value >= target;
  if (field === 'location' && target === '서울') return typeof value === 'string' && value.startsWith('서울 ');
  if (field === 'location') return value === '서울 ' + target;
  if (field === 'skill_required' || field === 'skill_customer') return Array.isArray(value) && value.includes(target);
  return value === target;
}

export function search(query: string, explicit: Filters = {}): SearchResponse {
  const parsed = parse(query);
  const warnings = [...parsed.warnings];
  for (const [field, value] of entries(explicit)) {
    if (parsed.filters[field] !== undefined && parsed.filters[field] !== value) {
      warnings.push('문장과 선택한 조건이 충돌해요: ' + LABEL[field]);
    }
  }
  const conditions = entries({...parsed.filters, ...explicit});
  const when = parsed.at ?? DEMO_CLOCK;
  const excluded: SearchResponse['excluded'] = {};
  const response = {
    dataset: 'fictional', snapshotAt: CATALOG.snapshot_at, demoClock: CATALOG.as_of, evaluatedAt: kstAt(when),
    conditions: conditions.map(([field, value]) => ({field, label: LABEL[field], value})),
    warnings, excluded,
  } as const;
  if (warnings.length) return {...response, status: 'unsupported', results: []};

  const skip = (key: Exclusion) => { excluded[key] = (excluded[key] ?? 0) + 1; };
  const ranked: {card: ResultCard; score: number}[] = [];
  for (const job of CATALOG.items) {
    const state = availability(job, when);
    if (state !== 'open') { skip(state); continue; }
    const mismatches = conditions.filter(([field, value]) => !strictMatch(job, field, value));
    if (mismatches.length) {
      skip(mismatches.some(([field]) => job.facts[field]?.value === undefined) ? 'unverified_condition' : 'condition_not_met');
      continue;
    }
    // Only score words found in a section new readers can inspect.
    const sectionMatches = Object.entries(job.sections).filter(([, body]) =>
      typeof body === 'string' && parsed.words.some(word => body.toLowerCase().includes(word)));
    if (parsed.words.length && !sectionMatches.length) { skip('keyword_unmatched'); continue; }
    const score = parsed.words.filter(word => sectionMatches.some(([, body]) => body?.toLowerCase().includes(word))).length;

    const evidence: Evidence[] = [];
    for (const field of ['status', 'deadline', ...conditions.map(([key]) => key)] as const) {
      const fact = job.facts[field];
      if (fact) evidence.push({field, section: fact.section, quote: fact.quote});
    }
    for (const [section, quote] of sectionMatches.slice(0, 2)) if (quote) evidence.push({field: 'keyword', section, quote});
    ranked.push({score, card: {id: job.id, company: job.company, title: job.title,
      checkedAt: job.checked_at, sourceUrl: EXPERIMENT_PATH + '/sources/' + job.id,
      deadlineAt: String(job.facts.deadline?.value), evidence}});
  }
  const results = ranked.sort((a, b) => b.score - a.score || a.card.deadlineAt.localeCompare(b.card.deadlineAt) ||
    a.card.id.localeCompare(b.card.id)).slice(0, 5).map(item => item.card);
  return {...response, status: results.length ? 'matched' : 'not_verified', results};
}
