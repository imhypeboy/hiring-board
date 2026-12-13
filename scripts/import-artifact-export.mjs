// Claude 아티팩트 DB 내보내기(postings, meta/radar)를 저장소 형식(public/data/*.json)으로 바꿔요 (ADR 0004).
// 사용: node scripts/import-artifact-export.mjs <내보낸 폴더>
//   <폴더>/postings/<doc_id>.json, <폴더>/meta/radar.json  (ArtifactData의 out_dir 형식)
//
// - 허용한 필드만 옮겨요. DB 메타 필드(id·version 등)나 모르는 필드는 버려요.
// - sample:true는 빼요. url이 https가 아니거나 없으면 null(화면에서 "원문 링크 없음").
// - 지원 기록(apps)은 읽지 않아요. 이 스크립트는 apps 폴더가 있어도 무시해요.
// - 정리 규칙(CLAUDE.md §4.2)을 여기서 지켜요. 예약 작업은 공개 아티팩트 DB의 문서를 지울 수 없어
//   마감 지난 공고가 DB에 계속 쌓여요. 그대로 옮기면 80건 상한 검사에 걸려 반영이 멈춰요.
// 결과는 반드시 `npm test`(src/lib/data.test.ts)를 통과해야 배포돼요.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const FIELDS = ['company', 'title', 'kind', 'career', 'fit', 'deadline', 'url', 'source', 'isNew', 'sample'];
const ID_RE = /^[A-Za-z0-9_-]+$/;
const KINDS = ['정규직', '계약직', '채용연계형 인턴', '인턴'];
const CAREERS = ['신입', '경력', '신입·경력', '경력무관'];
const FITS = ['높음', '보통', '낮음'];
const DEADLINE_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+09:00$/;
const DAY = 24 * 3600e3;
export const MAX_POSTINGS = 80;
export const KEEP_DAYS = 7;

/** 뜻이 분명한 표기만 정해진 값으로 맞춰요: `경력(3년 이상)` → `경력`, `신입·경력무관` → `경력무관` */
export function normalizeCareer(value) {
  const v = String(value ?? '').trim();
  if (/^경력\s*\(.*\)$/.test(v)) return '경력';
  if (v === '신입·경력무관') return '경력무관';
  return v;
}

/** 규칙에 맞지 않는 이유. 문제가 없으면 null */
export function problemOf(p) {
  if (!KINDS.includes(p.kind)) return `kind=${p.kind}`;
  if (!CAREERS.includes(p.career)) return `career=${p.career}`;
  if (!FITS.includes(p.fit)) return `fit=${p.fit}`;
  if (p.deadline !== null && !(DEADLINE_RE.test(p.deadline) && !Number.isNaN(Date.parse(p.deadline)))) return `deadline=${p.deadline}`;
  return null;
}

/**
 * 마감 7일 지난 공고와 같은 회사·제목의 중복을 빼고 80건으로 줄여요.
 * 남기는 순서: 접수 중 → 적합도 높음 → 마감 임박(상시는 맨 뒤) → 새 공고.
 */
export function tidyPostings(postings, now) {
  const time = (p) => (p.deadline === null ? Infinity : Date.parse(p.deadline));
  const seen = new Map();
  for (const p of postings) {
    if (time(p) < now.getTime() - KEEP_DAYS * DAY) continue;
    const key = `${p.company}\n${p.title}`;
    const before = seen.get(key);
    if (!before || time(p) > time(before)) seen.set(key, p);
  }
  const closed = (p) => (time(p) < now.getTime() ? 1 : 0);
  const byTime = (a, b) => (time(a) === time(b) ? 0 : time(a) - time(b));
  return [...seen.values()]
    .sort(
      (a, b) =>
        closed(a) - closed(b) ||
        FITS.indexOf(a.fit) - FITS.indexOf(b.fit) ||
        byTime(a, b) ||
        Number(b.isNew) - Number(a.isNew) ||
        a.id.localeCompare(b.id),
    )
    .slice(0, MAX_POSTINGS);
}

export function toRepoPosting(id, doc) {
  if (!ID_RE.test(id)) throw new Error(`bad id: ${id}`);
  const out = { id };
  for (const k of FIELDS) out[k] = doc[k] ?? null;
  out.url = typeof out.url === 'string' && out.url.startsWith('https://') ? out.url : null;
  out.isNew = out.isNew === true;
  out.sample = out.sample === true;
  for (const k of ['company', 'title', 'kind', 'career', 'source']) {
    if (typeof out[k] !== 'string' || !out[k].trim()) throw new Error(`${id}: missing ${k}`);
    out[k] = out[k].trim();
  }
  out.career = normalizeCareer(out.career);
  return out;
}

export function toRepoRadar(doc) {
  if (!doc || typeof doc.lastRun !== 'string') throw new Error('radar.lastRun missing');
  // 수집 쪽이 +09:00 같은 오프셋으로 적어도 같은 시각의 UTC(Z)로 맞춰요. 저장 형식은 UTC가 기준(data.test.ts).
  const time = new Date(doc.lastRun);
  if (Number.isNaN(time.getTime())) throw new Error(`radar.lastRun invalid: ${doc.lastRun}`);
  return { lastRun: time.toISOString().replace('.000Z', 'Z'), source: String(doc.source ?? '') };
}

function main(dir) {
  const pdir = join(dir, 'postings');
  const all = readdirSync(pdir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => toRepoPosting(f.slice(0, -5), JSON.parse(readFileSync(join(pdir, f), 'utf8'))))
    .filter((p) => !p.sample);
  // 값이 어긋난 공고 하나 때문에 하루치 반영이 멈추지 않게, 그 공고만 빼고 이유를 남겨요
  const valid = all.filter((p) => {
    const problem = problemOf(p);
    if (problem) console.warn(`skip ${p.id}: ${problem}`);
    return !problem;
  });
  const postings = tidyPostings(valid, new Date()).sort((a, b) => a.id.localeCompare(b.id));
  // 읽기가 실패해 빈 폴더가 들어오면 화면이 비지 않게 멈춰요
  if (!postings.length) throw new Error('no postings to export');
  const radar = toRepoRadar(JSON.parse(readFileSync(join(dir, 'meta', 'radar.json'), 'utf8')));
  writeFileSync(new URL('../public/data/postings.json', import.meta.url), JSON.stringify(postings, null, 1) + '\n');
  writeFileSync(new URL('../public/data/radar.json', import.meta.url), JSON.stringify(radar, null, 1) + '\n');
  console.log(`postings ${postings.length} (DB ${all.length}), radar.lastRun ${radar.lastRun}`);
}

if (process.argv[1] && process.argv[1].endsWith('import-artifact-export.mjs')) {
  const dir = process.argv[2];
  if (!dir) {
    console.error('usage: node scripts/import-artifact-export.mjs <export dir>');
    process.exit(2);
  }
  main(dir);
}
