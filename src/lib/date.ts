// 날짜는 모두 KST(UTC+9) 기준으로 계산해요. 브라우저 시간대(getHours 등)를 직접 쓰지 않아요.

export const DAY_MS = 864e5;
export const WD = ['일', '월', '화', '수', '목', '금', '토'] as const;

export interface KstParts {
  y: number;
  m: number;
  d: number;
  /** 요일 0(일)~6(토) */
  w: number;
  h: number;
  mi: number;
}

export type DdayClass = 'hot' | 'near' | 'far' | 'past';

export interface Dday {
  /** KST 날짜 차이 (마감일 - 오늘) */
  diff: number;
  past: boolean;
  cls: DdayClass;
  txt: string;
}

export const pad = (n: number) => String(n).padStart(2, '0');

export function toDate(iso: string | Date | null | undefined): Date | null {
  if (!iso) return null;
  const d = iso instanceof Date ? iso : new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Date를 KST 기준으로 분해 (+9h 후 UTC getter) */
export function kp(d: Date): KstParts {
  const k = new Date(d.getTime() + 9 * 3600e3);
  return {
    y: k.getUTCFullYear(),
    m: k.getUTCMonth() + 1,
    d: k.getUTCDate(),
    w: k.getUTCDay(),
    h: k.getUTCHours(),
    mi: k.getUTCMinutes(),
  };
}

/** KST 날짜 단위 일련번호. D-day 계산의 기준 */
export function dayNum(d: Date): number {
  const p = kp(d);
  return Date.UTC(p.y, p.m - 1, p.d) / DAY_MS;
}

export function dday(iso: string | Date | null | undefined, now: Date = new Date()): Dday | null {
  const d = toDate(iso);
  if (!d) return null;
  const diff = dayNum(d) - dayNum(now);
  const past = d <= now;
  const cls: DdayClass = past ? 'past' : diff <= 3 ? 'hot' : diff <= 7 ? 'near' : 'far';
  const txt = past ? (diff === 0 ? '오늘 마감됨' : 'D+' + -diff) : diff === 0 ? 'D-DAY' : 'D-' + diff;
  return { diff, past, cls, txt };
}

/** 예: `11.13 (금) 16:50` */
export function fmtDate(iso: string | Date | null | undefined, withTime = true): string {
  const d = toDate(iso);
  if (!d) return '';
  const p = kp(d);
  return `${p.m}.${pad(p.d)} (${WD[p.w]})` + (withTime ? ` ${pad(p.h)}:${pad(p.mi)}` : '');
}

/** 예: `10월 31일 오전 10:30` */
export function fmtStamp(iso: string | Date | null | undefined): string {
  const d = toDate(iso);
  if (!d) return '';
  const p = kp(d);
  const ap = p.h < 12 ? '오전' : '오후';
  return `${p.m}월 ${p.d}일 ${ap} ${p.h % 12 || 12}:${pad(p.mi)}`;
}

/** 예: `10월 31일 토요일` */
export function fmtToday(now: Date): string {
  const p = kp(now);
  return `${p.m}월 ${p.d}일 ${WD[p.w]}요일`;
}

/** 정렬용: 날짜가 없으면(상시) 맨 뒤 */
export const timeOrInf = (iso: string | Date | null | undefined) => toDate(iso)?.getTime() ?? Infinity;
