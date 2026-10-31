import type { Posting, Radar } from '../types';
import { DAY_MS, dayNum } from './date';

/**
 * 데모 날짜 재생: (오늘 - 수집일)만큼 마감일·수집 시각을 뒤로 옮겨,
 * 언제 열어도 수집 당일처럼 보이게 해요. `raw`면 원래 날짜.
 * ⚠️ 실데이터 연동(CLAUDE.md §8 2단계)을 하면 이 함수는 제거해야 해요.
 */
export function replaySnapshot(
  posts: Posting[],
  radar: Radar | null,
  now: Date,
  raw = false,
): { posts: Posting[]; radar: Radar | null } {
  const real = posts.filter((p) => !p.sample);
  const snap = radar?.lastRun ? dayNum(new Date(radar.lastRun)) : dayNum(now);
  const shift = raw ? 0 : Math.max(0, dayNum(now) - snap) * DAY_MS;
  if (!shift) return { posts: real, radar };
  const move = (iso: string) => new Date(+new Date(iso) + shift).toISOString();
  return {
    posts: real.map((p) => (p.deadline ? { ...p, deadline: move(p.deadline) } : p)),
    radar: radar ? { ...radar, lastRun: move(radar.lastRun) } : null,
  };
}
