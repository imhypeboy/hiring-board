// Claude 아티팩트 DB 내보내기(postings, meta/radar)를 저장소 형식(public/data/*.json)으로 바꿔요 (ADR 0004).
// 사용: node scripts/import-artifact-export.mjs <내보낸 폴더>
//   <폴더>/postings/<doc_id>.json, <폴더>/meta/radar.json  (ArtifactData의 out_dir 형식)
//
// - 허용한 필드만 옮겨요. DB 메타 필드(id·version 등)나 모르는 필드는 버려요.
// - sample:true는 빼요. url이 https가 아니거나 없으면 null(화면에서 "원문 링크 없음").
// - 지원 기록(apps)은 읽지 않아요. 이 스크립트는 apps 폴더가 있어도 무시해요.
// 결과는 반드시 `npm test`(src/lib/data.test.ts)를 통과해야 배포돼요.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const FIELDS = ['company', 'title', 'kind', 'career', 'fit', 'deadline', 'url', 'source', 'isNew', 'sample'];
const ID_RE = /^[A-Za-z0-9_-]+$/;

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
  const postings = readdirSync(pdir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => toRepoPosting(f.slice(0, -5), JSON.parse(readFileSync(join(pdir, f), 'utf8'))))
    .filter((p) => !p.sample)
    .sort((a, b) => a.id.localeCompare(b.id));
  const radar = toRepoRadar(JSON.parse(readFileSync(join(dir, 'meta', 'radar.json'), 'utf8')));
  writeFileSync(new URL('../public/data/postings.json', import.meta.url), JSON.stringify(postings, null, 1) + '\n');
  writeFileSync(new URL('../public/data/radar.json', import.meta.url), JSON.stringify(radar, null, 1) + '\n');
  console.log(`postings ${postings.length}, radar.lastRun ${radar.lastRun}`);
}

if (process.argv[1] && process.argv[1].endsWith('import-artifact-export.mjs')) {
  const dir = process.argv[2];
  if (!dir) {
    console.error('usage: node scripts/import-artifact-export.mjs <export dir>');
    process.exit(2);
  }
  main(dir);
}
