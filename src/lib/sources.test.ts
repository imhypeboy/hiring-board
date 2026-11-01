import { describe, expect, it } from 'vitest';
import { freshness, sourceNotices, sourceStamp, type SourceLoad } from './sources';

const now = new Date('2026-11-02T10:00:00+09:00');
const src = (over: Partial<SourceLoad>): SourceLoad => ({
  key: 'private',
  label: '민간',
  ok: true,
  lastRun: '2026-11-01T23:05:00Z', // 11/2 08:05 KST
  ...over,
});

describe('freshness', () => {
  it('30시간 이내는 fresh, 넘으면 stale, 모르면 unknown', () => {
    expect(freshness('2026-11-01T23:05:00Z', now)).toBe('fresh');
    // 30시간 경계: 정확히 30시간은 아직 fresh, 1분 넘으면 stale
    expect(freshness('2026-10-31T19:00:00Z', now)).toBe('fresh');
    expect(freshness('2026-10-31T18:59:00Z', now)).toBe('stale');
    expect(freshness(null, now)).toBe('unknown');
    expect(freshness('잘못된 날짜', now)).toBe('unknown');
  });
});

describe('sourceStamp', () => {
  it('읽은 출처의 확인 시각만 KST로', () => {
    const s = sourceStamp([src({}), src({ key: 'public', label: '공공기관', lastRun: '2026-11-01T23:01:00Z' })]);
    expect(s).toBe('민간 11월 2일 오전 8:05 · 공공기관 11월 2일 오전 8:01 확인');
    expect(sourceStamp([src({ ok: false })])).toBe('');
  });
});

describe('sourceNotices', () => {
  it('문제가 없으면 안내 없음', () => {
    expect(sourceNotices([src({}), src({ key: 'public', label: '공공기관' })], now)).toEqual([]);
  });
  it('한 출처 실패: 나머지는 보인다고 안내 (정상 0건과 구분)', () => {
    const n = sourceNotices([src({}), src({ key: 'public', label: '공공기관', ok: false })], now);
    expect(n).toEqual(['공공기관 공고를 불러오지 못했어요. 나머지 공고만 보여요.']);
  });
  it('모두 실패는 화면 전체 오류가 맡으므로 여기선 안내하지 않음', () => {
    expect(sourceNotices([src({ ok: false }), src({ key: 'public', ok: false })], now)).toEqual([]);
  });
  it('오래된 출처는 원문 확인 안내', () => {
    const n = sourceNotices([src({ lastRun: '2026-10-30T23:00:00Z' })], now);
    expect(n).toHaveLength(1);
    expect(n[0]).toContain('민간 공고 반영이 늦어지고 있어요 (마지막 확인 10월 31일 오전 8:00)');
  });
});
