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
        const [posts, radar, alio] = await Promise.all([
          fetch(`${base}data/postings.json`).then((r) => {
            if (!r.ok) throw new Error(String(r.status));
            return r.json() as Promise<Posting[]>;
          }),
          fetch(`${base}data/radar.json`)
            .then((r) => (r.ok ? (r.json() as Promise<Radar>) : null))
            .catch(() => null),
          // 공공기관(알리오)은 매일 08:00 GitHub Actions가 갱신해요. 없거나 실패해도 민간 공고는 보여요
          fetch(`${base}data/alio.json`)
            .then((r) => (r.ok ? (r.json() as Promise<Posting[]>) : []))
            .catch(() => [] as Posting[]),
        ]);
        const raw = new URLSearchParams(location.search).has('raw');
        const replayed = replaySnapshot(posts, radar, new Date(), raw);
        // 날짜 재생은 민간 스냅샷에만 적용해요. 알리오는 매일 새로 받으므로 그대로 써요
        const seen = new Set(replayed.posts.map((p) => p.id));
        const merged = [...replayed.posts, ...alio.filter((p) => !p.sample && !seen.has(p.id))];
        if (alive) setData({ state: 'ready', posts: merged, radar: replayed.radar, apps: [] });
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
