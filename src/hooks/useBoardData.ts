import { useCallback, useEffect, useState } from 'react';
import type { Application, Posting, Radar } from '../types';
import type { SourceLoad } from '../lib/sources';

export type LoadState = 'loading' | 'ready' | 'error';

export interface BoardData {
  /** 두 출처가 모두 실패했을 때만 error. 하나라도 읽으면 ready */
  state: LoadState;
  posts: Posting[];
  /** 출처별 상태 (민간, 공공기관) */
  sources: SourceLoad[];
  /** 정적 데이터에는 지원 기록이 없어요 (개인 데이터라 커밋 금지) */
  apps: Application[];
  /** 실패한 출처를 다시 불러와요 */
  reload: () => void;
}

const getJson = async <T>(path: string): Promise<T> => {
  const r = await fetch(path, { cache: 'no-store' });
  if (!r.ok) throw new Error(String(r.status));
  return (await r.json()) as T;
};

/** 실패를 null로 바꿔, 한 파일이 실패해도 나머지를 쓸 수 있게 해요 */
const settle = <T>(p: Promise<T>): Promise<T | null> => p.catch(() => null);

const realOnly = (list: unknown): Posting[] => (Array.isArray(list) ? (list as Posting[]).filter((p) => !p.sample) : []);

/**
 * 정적 데이터(public/data/*.json) 읽기. 2단계에서 API 호출로 바꿀 자리예요.
 * 마감일·수집 시각은 원본 그대로 써요 (예전 데모용 날짜 재생은 없앴어요).
 */
export function useBoardData(): BoardData {
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  const [data, setData] = useState<Omit<BoardData, 'reload'>>({ state: 'loading', posts: [], sources: [], apps: [] });

  useEffect(() => {
    let alive = true;
    setData((d) => ({ ...d, state: d.posts.length ? d.state : 'loading' }));
    (async () => {
      const [posts, radar, alio, alioMeta] = await Promise.all([
        settle(getJson<Posting[]>('/data/postings.json')),
        settle(getJson<Radar>('/data/radar.json')),
        settle(getJson<Posting[]>('/data/alio.json')),
        settle(getJson<{ lastRun?: string }>('/data/alio-meta.json')),
      ]);
      if (!alive) return;

      const sources: SourceLoad[] = [
        { key: 'private', label: '민간', ok: Array.isArray(posts), lastRun: radar?.lastRun ?? null },
        { key: 'public', label: '공공기관', ok: Array.isArray(alio), lastRun: alioMeta?.lastRun ?? null },
      ];
      const priv = realOnly(posts);
      const seen = new Set(priv.map((p) => p.id));
      const merged = [...priv, ...realOnly(alio).filter((p) => !seen.has(p.id))];
      const anyOk = sources.some((s) => s.ok);
      setData({ state: anyOk ? 'ready' : 'error', posts: merged, sources, apps: [] });
    })();
    return () => {
      alive = false;
    };
  }, [tick]);

  return { ...data, reload };
}
