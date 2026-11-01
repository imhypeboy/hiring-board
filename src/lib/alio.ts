// 공공기관 채용정보(알리오) API 응답 → 보드 공고 형식 (ADR 0004).
// API: 재정경제부_공공기관 채용정보 조회서비스, GET https://apis.data.go.kr/1051000/recruitment/list
//
// ⚠️ 이 파일은 scripts/fetch-alio.ts가 Node로 직접 실행하므로 다른 모듈을 값으로 import하지 않아요
//    (타입 import만 허용 — 실행 시 지워져요).
// 거르기는 코드값이 아니라 응답의 "이름" 필드로 해요. 코드표가 공개 문서에 없어서,
// 추측한 코드로 거르면 공고를 놓칠 수 있기 때문이에요.
import type { Fit, Posting } from '../types';

export const ALIO_LIST_URL = 'https://apis.data.go.kr/1051000/recruitment/list';
export const ALIO_MAX = 60;

/** API 목록 항목 중 쓰는 필드만 */
export interface AlioItem {
  recrutPblntSn: number | string;
  instNm?: string;
  recrutPbancTtl?: string;
  recrutSeNm?: string;
  hireTypeNmLst?: string;
  workRgnNmLst?: string;
  ncsCdNmLst?: string;
  acbgCondNmLst?: string;
  pbancEndYmd?: string;
  srcUrl?: string;
  replmprYn?: string;
}

export interface AlioOptions {
  /** 근무지에 하나라도 포함되면 통과. 기본: 서울 */
  regions: string[];
}
export const DEFAULT_ALIO_OPTIONS: AlioOptions = { regions: ['서울'] };

/** 목록 응답 해석. 게이트웨이 오류(키 미등록 등)와 API 오류는 예외로 */
export function parseAlioList(json: unknown): { items: AlioItem[]; totalCount: number } {
  const j = json as Record<string, any>;
  const gw = j?.OpenAPI_ServiceResponse?.cmmMsgHeader;
  if (gw) throw new Error(`alio gateway error: ${gw.returnAuthMsg ?? gw.errMsg ?? 'unknown'}`);
  if (Number(j?.resultCode) !== 200) throw new Error(`alio error ${j?.resultCode}: ${j?.resultMsg ?? ''}`);
  // 명세상 result[]의 원소가 { item: {...} }로 감싸져 올 수도 있어 두 형태 모두 받아요
  const items = (Array.isArray(j.result) ? j.result : []).map((r: any) => (r?.item ?? r) as AlioItem);
  return { items, totalCount: Number(j.totalCount ?? 0) };
}

/** 다시 시도할 만한 HTTP 상태: 429(호출 한도), 5xx(서버 오류) */
export const isTransient = (status: number) => status === 429 || status >= 500;

/**
 * 진행 중 공고를 빠짐없이 받았는지. 서로 다른 공고 번호 수가 API가 알려 준 전체 건수보다 적으면 예외.
 * 페이지 상한에 걸렸거나, 중간에 빈 페이지가 왔거나, 수집 중 목록이 밀려 같은 공고가 두 번 온 경우를 잡아요.
 * 정상 0건(전체 0건)은 통과해요.
 */
export function assertComplete(items: AlioItem[], total: number): void {
  if (!Number.isFinite(total) || total < 0) throw new Error(`alio incomplete: invalid totalCount ${total}`);
  const unique = new Set(items.map((it) => String(it.recrutPblntSn))).size;
  if (unique < total) throw new Error(`alio incomplete: got ${unique} unique of ${total}`);
}

/** 평문으로: 태그는 더 이상 바뀌지 않을 때까지 반복 제거하고, 남은 꺾쇠도 지워요 (<scr<script>ipt> 대비) */
const clean = (s: unknown, max: number) => {
  let text = String(s ?? '');
  let prev: string;
  do {
    prev = text;
    text = text.replace(/<[^<>]*>/g, '');
  } while (text !== prev);
  return text.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
};

/** 'YYYYMMDD' 또는 'YYYY-MM-DD' → 그날 23:59 KST. 모르는 형식이면 null(상시로 취급하지 않고 제외) */
export function ymdToDeadline(ymd: string | undefined): string | null {
  const m = String(ymd ?? '').match(/^(\d{4})-?(\d{2})-?(\d{2})$/);
  return m ? `${m[1]}-${m[2]}-${m[3]}T23:59:00+09:00` : null;
}

/** 직무(NCS 대분류 이름)로 적합도. 관심 밖이면 null(제외) */
export function alioFit(ncsNames: string | undefined): Fit | null {
  const s = String(ncsNames ?? '').replace(/[\s.·ㆍ]/g, '');
  if (s.includes('정보통신')) return '높음';
  if (s.includes('경영회계사무')) return '보통';
  return null;
}

/** 채용구분 → 보드 형식. 경력만·외국인 전형은 null(제외) */
export function alioCareer(se: string | undefined): '신입' | '신입·경력' | null {
  const s = String(se ?? '').replace(/\s/g, '');
  if (s === '신입') return '신입';
  if (/^신입[+·,/]경력$/.test(s)) return '신입·경력';
  return null;
}

const listHas = (lst: string | undefined, words: string[]) => {
  const s = String(lst ?? '');
  return words.some((w) => s.includes(w));
};

/** 고용형태 목록에 '정규직'이 정확히 있는지. 문자열 포함으로 보면 '비정규직'도 통과해서 항목 단위로 비교해요 */
export function hasRegularType(lst: string | undefined): boolean {
  return String(lst ?? '')
    .split(/[,·/]/)
    .some((t) => t.trim() === '정규직');
}

/**
 * 제목으로 기간제·계약직·일용직 공고 거르기.
 * 고용형태 목록에 정규직이 섞여 와도 제목이 "기간제 근로자 채용"이면 정규직 자리가 아니라서 제목도 봐요.
 * 단 "정규직, 계약직"처럼 정규직 자리가 함께 있다고 제목에 적힌 공고는 남겨요.
 */
export function isTempOnlyTitle(title: string): boolean {
  const temp = /기간제|계약직|일용|비정규직|단기\s*근로/.test(title);
  const regular = /(^|[^비])정규직/.test(title);
  return temp && !regular;
}

export function alioUrl(item: AlioItem): string {
  const src = String(item.srcUrl ?? '').trim();
  if (/^https:\/\/[^\s<>"']+$/.test(src)) return src;
  return `https://job.alio.go.kr/recruitview.do?idx=${encodeURIComponent(String(item.recrutPblntSn))}`;
}

/**
 * 조건에 맞는 공고만 보드 형식으로. 스크린샷 조건과 같음:
 * 근무지(서울) · 정규직 · 신입 또는 신입+경력 · 대졸(4년) 또는 학력무관 · 대체인력 제외 · 직무(정보통신/경영·회계·사무)
 */
export function selectAlio(items: AlioItem[], prevIds: Set<string>, opts: AlioOptions = DEFAULT_ALIO_OPTIONS): Posting[] {
  const out = new Map<string, Posting>();
  for (const it of items) {
    const sn = String(it.recrutPblntSn ?? '').trim();
    if (!/^\d+$/.test(sn)) continue;
    if (!listHas(it.workRgnNmLst, opts.regions)) continue;
    if (!hasRegularType(it.hireTypeNmLst)) continue;
    if (it.replmprYn === 'Y') continue;
    if (it.acbgCondNmLst && !listHas(it.acbgCondNmLst, ['대졸(4년)', '학력무관'])) continue;
    const career = alioCareer(it.recrutSeNm);
    const fit = alioFit(it.ncsCdNmLst);
    const deadline = ymdToDeadline(it.pbancEndYmd);
    const company = clean(it.instNm, 80);
    const title = clean(it.recrutPbancTtl, 200);
    if (!career || !fit || !deadline || !company || !title) continue;
    if (isTempOnlyTitle(title)) continue;
    const id = `alio-${sn}`;
    out.set(id, {
      id,
      company,
      title,
      kind: '정규직',
      career,
      fit,
      deadline,
      url: alioUrl(it),
      source: '알리오',
      isNew: !prevIds.has(id),
      sample: false,
    });
  }
  const rank = (f: Fit) => (f === '높음' ? 0 : 1);
  return [...out.values()]
    .sort((a, b) => a.deadline!.localeCompare(b.deadline!) || rank(a.fit) - rank(b.fit) || a.id.localeCompare(b.id))
    .slice(0, ALIO_MAX);
}
