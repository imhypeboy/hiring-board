import { describe, expect, it } from 'vitest';
import { nextSwitch, resolveTheme, themeAt, toggleTheme } from './theme';

// 현지 시각 기준이라 로컬 생성자(new Date(y, m, d, h, mi))로 만들어요
const at = (h: number, mi = 0, day = 31) => new Date(2026, 9, day, h, mi);

describe('themeAt', () => {
  it('07:00~18:59 라이트, 나머지 다크', () => {
    expect(themeAt(at(6, 59))).toBe('dark');
    expect(themeAt(at(7, 0))).toBe('light');
    expect(themeAt(at(12))).toBe('light');
    expect(themeAt(at(18, 59))).toBe('light');
    expect(themeAt(at(19, 0))).toBe('dark');
    expect(themeAt(at(0, 0))).toBe('dark');
  });
});

describe('nextSwitch', () => {
  it('새벽 → 오늘 07시, 낮 → 오늘 19시, 저녁 → 내일 07시', () => {
    expect(nextSwitch(at(3))).toEqual(at(7));
    expect(nextSwitch(at(7))).toEqual(at(19));
    expect(nextSwitch(at(18, 59))).toEqual(at(19));
    expect(nextSwitch(at(19))).toEqual(new Date(2026, 10, 1, 7));
    expect(nextSwitch(at(23, 30))).toEqual(new Date(2026, 10, 1, 7));
  });
});

describe('toggle / resolve', () => {
  it('낮에 토글하면 19시까지 다크', () => {
    const o = toggleTheme(at(10), null);
    expect(o).toEqual({ theme: 'dark', until: at(19).toISOString() });
    expect(resolveTheme(at(18), o)).toBe('dark');
  });
  it('수동 선택은 다음 전환 시각이 지나면 자동으로 돌아감', () => {
    const o = toggleTheme(at(10), null);
    expect(resolveTheme(at(19, 1), o)).toBe('dark'); // 19시 이후 자동도 다크
    expect(resolveTheme(new Date(2026, 10, 1, 8), o)).toBe('light'); // 다음 날 아침은 자동 라이트
  });
  it('저녁에 토글하면 다음 날 07시까지 라이트', () => {
    const o = toggleTheme(at(21), null);
    expect(o?.theme).toBe('light');
    expect(resolveTheme(new Date(2026, 10, 1, 6), o)).toBe('light');
    expect(resolveTheme(new Date(2026, 10, 1, 7, 1), o)).toBe('light'); // 만료 후 자동도 라이트
    expect(resolveTheme(new Date(2026, 10, 1, 19, 1), o)).toBe('dark');
  });
  it('한 번 더 토글하면 수동 선택이 지워지고 자동으로', () => {
    const o = toggleTheme(at(10), null);
    expect(toggleTheme(at(11), o)).toBeNull();
  });
  it('만료되었거나 잘못된 값은 무시', () => {
    expect(resolveTheme(at(10), { theme: 'dark', until: at(9).toISOString() })).toBe('light');
    expect(resolveTheme(at(10), { theme: 'blue' as 'dark', until: at(19).toISOString() })).toBe('light');
  });
});
