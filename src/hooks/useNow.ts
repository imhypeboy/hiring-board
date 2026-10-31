import { useEffect, useState } from 'react';

/** 60초마다 갱신되는 현재 시각. D-day·레일이 자정을 넘기면 저절로 바뀌어요 */
export function useNow(intervalMs = 60_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), intervalMs);
    return () => window.clearInterval(t);
  }, [intervalMs]);
  return now;
}
