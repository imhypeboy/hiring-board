import { describe, expect, it } from 'vitest';
import { dayNum, dday, fmtDate, fmtStamp, kp } from './date';

describe('kp / dayNum (KST)', () => {
  it('UTC 15:00 이후는 KST로 다음 날', () => {
    const d = new Date('2026-10-31T15:30:00Z'); // KST 11-01 00:30
    expect(kp(d)).toMatchObject({ y: 2026, m: 11, d: 1, h: 0, mi: 30, w: 0 });
  });
  it('같은 KST 날짜면 dayNum이 같다', () => {
    expect(dayNum(new Date('2026-10-31T00:00:00+09:00'))).toBe(dayNum(new Date('2026-10-31T23:59:00+09:00')));
    expect(dayNum(new Date('2026-11-01T00:00:00+09:00')) - dayNum(new Date('2026-10-31T23:59:00+09:00'))).toBe(1);
  });
});

describe('dday', () => {
  const now = new Date('2026-10-31T10:00:00+09:00');
  it('오늘 마감 전이면 D-DAY / hot', () => {
    expect(dday('2026-10-31T23:59:00+09:00', now)).toEqual({ diff: 0, past: false, cls: 'hot', txt: 'D-DAY' });
  });
  it('오늘 이미 지난 마감', () => {
    expect(dday('2026-10-31T09:00:00+09:00', now)?.txt).toBe('오늘 마감됨');
  });
  it('3일 이내 hot, 7일 이내 near, 그 뒤 far', () => {
    expect(dday('2026-11-03T12:00:00+09:00', now)?.cls).toBe('hot');
    expect(dday('2026-11-04T12:00:00+09:00', now)?.cls).toBe('near');
    expect(dday('2026-11-07T12:00:00+09:00', now)?.cls).toBe('near');
    expect(dday('2026-11-08T12:00:00+09:00', now)).toMatchObject({ cls: 'far', txt: 'D-8' });
  });
  it('지난 마감은 D+n', () => {
    expect(dday('2026-10-29T12:00:00+09:00', now)).toMatchObject({ past: true, cls: 'past', txt: 'D+2' });
  });
  it('null / 잘못된 값은 null', () => {
    expect(dday(null, now)).toBeNull();
    expect(dday('not-a-date', now)).toBeNull();
  });
  it('자정 직전·직후 경계는 접속 시간대와 무관하게 KST 기준', () => {
    const lateNight = new Date('2026-10-31T23:59:00+09:00');
    expect(dday('2026-11-01T00:01:00+09:00', lateNight)?.txt).toBe('D-1');
  });
});

describe('포맷', () => {
  it('fmtDate', () => {
    expect(fmtDate('2026-11-13T16:50:00+09:00')).toBe('11.13 (금) 16:50');
    expect(fmtDate('2026-11-13T16:50:00+09:00', false)).toBe('11.13 (금)');
  });
  it('fmtStamp', () => {
    expect(fmtStamp('2026-10-31T01:30:00Z')).toBe('10월 31일 오전 10:30');
    expect(fmtStamp('2026-10-31T03:05:00Z')).toBe('10월 31일 오후 12:05');
  });
});
