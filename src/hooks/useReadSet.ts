import { useCallback, useState } from 'react';

const KEY = 'board-read';
const LIMIT = 400;

function load(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(KEY) || '[]') as string[]);
  } catch {
    return new Set();
  }
}

/** 알림 읽음 상태. 이 브라우저에만 저장돼요 */
export function useReadSet() {
  const [read, setRead] = useState<Set<string>>(load);

  const markRead = useCallback((ids: string[]) => {
    setRead((prev) => {
      const next = new Set(prev);
      ids.forEach((id) => next.add(id));
      try {
        localStorage.setItem(KEY, JSON.stringify([...next].slice(-LIMIT)));
      } catch {
        /* 저장 실패는 무시 */
      }
      return next;
    });
  }, []);

  return { read, markRead };
}
