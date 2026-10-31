import { useCallback, useEffect, useState } from 'react';
import type { Theme } from '../types';
import {
  isActive,
  nextSwitch,
  readOverride,
  resolveTheme,
  toggleTheme,
  writeOverride,
  type ThemeOverride,
} from '../lib/theme';

/** 시간대 자동 테마 + 수동 토글. `<html data-theme>`를 직접 바꿔요 */
export function useTheme(): { theme: Theme; manual: boolean; toggle: () => void } {
  const [override, setOverride] = useState<ThemeOverride | null>(() => readOverride());
  const [now, setNow] = useState(() => new Date());

  // 다음 전환 시각(07시/19시)에 정확히 다시 계산. 수동 선택 만료도 같은 시각이에요.
  useEffect(() => {
    const ms = Math.max(1000, +nextSwitch(now) - Date.now() + 500);
    const t = window.setTimeout(() => setNow(new Date()), ms);
    return () => window.clearTimeout(t);
  }, [now]);

  // 탭을 오래 띄워 두었다가 돌아오면 다시 확인 (setTimeout은 백그라운드에서 늦어질 수 있음)
  useEffect(() => {
    const onVis = () => document.visibilityState === 'visible' && setNow(new Date());
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  // 다른 탭에서 바꾼 테마 따라가기
  useEffect(() => {
    const onStorage = () => setOverride(readOverride());
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const theme = resolveTheme(now, override);
  const manual = isActive(override, now);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const toggle = useCallback(() => {
    const t = new Date();
    setNow(t);
    setOverride((prev) => {
      const next = toggleTheme(t, prev);
      writeOverride(next);
      return next;
    });
  }, []);

  return { theme, manual, toggle };
}
