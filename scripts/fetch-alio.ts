// 공공기관 채용정보(알리오)를 매일 가져와 public/data/alio.json으로 저장해요 (ADR 0004).
// 실행: ALIO_SERVICE_KEY=... node scripts/fetch-alio.ts   (Node 22.18+ TypeScript 직접 실행)
//
// - 인증키는 환경변수로만 받고, 로그·오류 메시지·파일 어디에도 남기지 않아요.
// - 진행 중 공고(ongoingYn=Y)를 100건씩 끝까지 읽고, 조건 거르기는 src/lib/alio.ts가 해요.
// - 결과는 `npm test`(src/lib/data.test.ts)를 통과해야 커밋돼요 (.github/workflows/alio.yml).
import { readFileSync, writeFileSync } from 'node:fs';
import {
  ALIO_LIST_URL,
  DEFAULT_ALIO_OPTIONS,
  assertComplete,
  isTransient,
  parseAlioList,
  selectAlio,
  type AlioItem,
} from '../src/lib/alio.ts';

const PAGE_SIZE = 100;
const MAX_PAGES = 30; // 하루 호출 한도(개발 1,000건)에 비해 충분히 작게
const OUT = new URL('../public/data/alio.json', import.meta.url);
const META = new URL('../public/data/alio-meta.json', import.meta.url);

const key = process.env.ALIO_SERVICE_KEY?.trim();
if (!key) {
  console.error('ALIO_SERVICE_KEY가 없어요. 공공데이터포털 인증키를 환경변수로 넣어 주세요.');
  process.exit(2);
}
const redact = (s: string) => s.split(key).join('***').split(encodeURIComponent(key)).join('***');

/** "fetch failed"만으로는 원인을 알 수 없어서, 연결 오류의 원인(code·message)까지 이어 붙여요 */
function describe(e: unknown): string {
  const parts: string[] = [];
  for (let cur: any = e, depth = 0; cur && depth < 4; cur = cur.cause, depth++) {
    parts.push([cur.code, cur.message ?? String(cur)].filter(Boolean).join(' '));
  }
  return parts.join(' <- ');
}

const TRIES = 3;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * 일시적인 실패만 2번 더 시도해요: 연결 오류·시간 초과, HTTP 429(호출 한도), 5xx(서버 오류).
 * 인증 오류(403 등)는 다시 해도 같으니 바로 돌려줘요.
 */
async function fetchWithRetry(url: URL): Promise<Response> {
  for (let attempt = 1; ; attempt++) {
    let reason: string;
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(20_000), headers: { accept: 'application/json' } });
      if (!isTransient(res.status) || attempt >= TRIES) return res;
      await res.body?.cancel();
      reason = `HTTP ${res.status}`;
    } catch (e) {
      if (attempt >= TRIES) throw new Error(`network error after ${attempt} tries: ${describe(e)}`);
      reason = describe(e);
    }
    console.warn(`alio: 일시적 실패, 다시 시도 (${attempt}/${TRIES}): ${redact(reason)}`);
    await sleep(2000 * attempt);
  }
}

async function fetchPage(pageNo: number) {
  const url = new URL(ALIO_LIST_URL);
  url.searchParams.set('serviceKey', key!);
  url.searchParams.set('resultType', 'json');
  url.searchParams.set('ongoingYn', 'Y');
  url.searchParams.set('numOfRows', String(PAGE_SIZE));
  url.searchParams.set('pageNo', String(pageNo));
  const res = await fetchWithRetry(url);
  const text = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${redact(text.slice(0, 200))}`);
  try {
    return parseAlioList(JSON.parse(text));
  } catch (e) {
    throw new Error(redact(e instanceof Error ? e.message : String(e)) + ` (page ${pageNo})`);
  }
}

/** 어제 결과(isNew 판단용). 확인 후 읽기 사이의 경쟁을 피하려고 바로 읽고, 없으면 빈 목록 */
function readPrevious(): { id: string }[] {
  try {
    return JSON.parse(readFileSync(OUT, 'utf8')) as { id: string }[];
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw e;
  }
}

async function main() {
  const all: AlioItem[] = [];
  let total = Infinity;
  for (let page = 1; page <= MAX_PAGES && all.length < total; page++) {
    const { items, totalCount } = await fetchPage(page);
    total = totalCount;
    all.push(...items);
    if (items.length === 0) break;
    await sleep(300);
  }

  // 다 받지 못했으면(상한 도달·중간 빈 페이지) 파일을 쓰지 않고 실패해요. 어제 정상 데이터가 그대로 남아요
  assertComplete(all, total);

  const prev = readPrevious();
  const postings = selectAlio(all, new Set(prev.map((p) => p.id)), DEFAULT_ALIO_OPTIONS);

  writeFileSync(OUT, JSON.stringify(postings, null, 1) + '\n');
  writeFileSync(
    META,
    JSON.stringify({ lastRun: new Date().toISOString(), fetched: all.length, total, kept: postings.length }, null, 1) + '\n',
  );
  console.log(`alio: fetched ${all.length}/${total}, kept ${postings.length}, new ${postings.filter((p) => p.isNew).length}`);
}

main().catch((e) => {
  console.error('alio fetch failed:', redact(e instanceof Error ? e.message : String(e)));
  process.exit(1);
});
