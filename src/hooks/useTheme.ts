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

/**
 * 시간대 자동 테마 + 수동 토글. `<html data-theme>`를 직접 바꿔요.
 *
 * ⚠️ 테마는 **보는 사람의 현지 시각과 localStorage**로 정해져서 서버에서는 알 수 없어요.
 * 서버(Vercel, UTC)에서 계산하면 브라우저(예: KST)와 결과가 달라 하이드레이션 오류(#418)가 나요.
 * 그래서 마운트 전에는 `theme: null`을 돌려주고, 첫 화면의 실제 테마는
 * layout의 인라인 스크립트가 정한 `<html data-theme>`를 CSS가 그대로 따라가요.
 */
export function useTheme(): { theme: Theme | null; manual: boolean; toggle: () => void } {
  const [mounted, setMounted] = useState(false);
  const [override, setOverride] = useState<ThemeOverride | null>(null);
  const [now, setNow] = useState(() => new Date());

  // 브라우저에서만: 저장된 수동 선택을 읽고 현재 시각으로 맞춰요
  useEffect(() => {
    setOverride(readOverride());
    setNow(new Date());
    setMounted(true);
  }, []);

  // 다음 전환 시각(07시/19시)에 정확히 다시 계산. 수동 선택 만료도 같은 시각이에요.
  useEffect(() => {
    if (!mounted) return;
    const ms = Math.max(1000, +nextSwitch(now) - Date.now() + 500);
    const t = window.setTimeout(() => setNow(new Date()), ms);
    return () => window.clearTimeout(t);
  }, [now, mounted]);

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

  const theme = mounted ? resolveTheme(now, override) : null;
  const manual = mounted && isActive(override, now);

  useEffect(() => {
    if (theme) document.documentElement.dataset.theme = theme;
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
