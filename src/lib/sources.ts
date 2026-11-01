// 출처별(민간·공공기관) 불러오기 상태와 신선도.
// "정상 0건"과 "불러오기 실패", "오래된 데이터"를 화면에서 구분하려고 따로 관리해요.
import { fmtStamp, toDate } from './date';

export type SourceKey = 'private' | 'public';

/** 훅이 채우는 원자료: 파일을 읽었는지, 마지막 수집 성공 시각 */
export interface SourceLoad {
  key: SourceKey;
  label: string;
  ok: boolean;
  /** 마지막 수집 성공 시각 (UTC ISO). 모르면 null */
  lastRun: string | null;
}

export type Freshness = 'fresh' | 'stale' | 'unknown';

/**
 * 매일 08:00 한 번 수집하므로, 하루(24시간)에 실행 지연 여유 6시간을 더한 30시간이 지나면 오래된 것으로 봐요.
 * 출처마다 주기가 달라지면 이 값을 출처별로 나눠요.
 */
export const STALE_HOURS = 30;

export function freshness(lastRun: string | null, now: Date): Freshness {
  const d = toDate(lastRun);
  if (!d) return 'unknown';
  return now.getTime() - d.getTime() > STALE_HOURS * 3600e3 ? 'stale' : 'fresh';
}

/** 공고 목록 머리에 붙는 확인 시각. 예: `민간 11월 1일 오전 9:53 · 공공기관 11월 1일 오후 4:02 확인` */
export function sourceStamp(sources: SourceLoad[]): string {
  const parts = sources.filter((s) => s.ok && s.lastRun).map((s) => `${s.label} ${fmtStamp(s.lastRun)}`);
  return parts.length ? `${parts.join(' · ')} 확인` : '';
}

/** 사용자에게 보여 줄 안내. 문제 없으면 빈 배열. 원문 오류나 내부 정보는 넣지 않아요 */
export function sourceNotices(sources: SourceLoad[], now: Date): string[] {
  const out: string[] = [];
  const failed = sources.filter((s) => !s.ok);
  if (failed.length && failed.length < sources.length) {
    out.push(`${failed.map((s) => s.label).join('·')} 공고를 불러오지 못했어요. 나머지 공고만 보여요.`);
  }
  for (const s of sources) {
    if (s.ok && freshness(s.lastRun, now) === 'stale') {
      out.push(`${s.label} 공고 반영이 늦어지고 있어요 (마지막 확인 ${fmtStamp(s.lastRun)}). 지원 전 원문을 확인해 주세요.`);
    }
  }
  return out;
}
