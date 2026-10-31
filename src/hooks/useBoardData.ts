import { useEffect, useState } from 'react';
import type { Application, Posting, Radar } from '../types';
import { replaySnapshot } from '../lib/demo';

export type LoadState = 'loading' | 'ready' | 'error';

export interface BoardData {
  state: LoadState;
  posts: Posting[];
  radar: Radar | null;
  /** 정적 데모에는 지원 기록이 없어요 (개인 데이터라 커밋 금지) */
  apps: Application[];
}

// 정적 파일은 사이트 루트에서 서빙돼요 (Vercel). 2단계에서 API 호출로 바뀌어요
const base = '/';

/** 정적 스냅샷(public/data/*.json) 읽기. 2단계에서 API 호출로 바꿀 자리예요 */
export function useBoardData(): BoardData {
  const [data, setData] = useState<BoardData>({ state: 'loading', posts: [], radar: null, apps: [] });

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [posts, radar] = await Promise.all([
          fetch(`${base}data/postings.json`).then((r) => {
            if (!r.ok) throw new Error(String(r.status));
            return r.json() as Promise<Posting[]>;
          }),
          fetch(`${base}data/radar.json`)
            .then((r) => (r.ok ? (r.json() as Promise<Radar>) : null))
            .catch(() => null),
        ]);
        const raw = new URLSearchParams(location.search).has('raw');
        const replayed = replaySnapshot(posts, radar, new Date(), raw);
        if (alive) setData({ state: 'ready', ...replayed, apps: [] });
      } catch {
        if (alive) setData((d) => ({ ...d, state: 'error' }));
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  return data;
}
