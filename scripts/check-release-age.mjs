// 잠금 파일의 모든 패키지(하위 의존성 포함)가 배포된 지 N일이 지났는지 검사해요 (ADR 0003 ①).
// 사용: node scripts/check-release-age.mjs [최소 일수=7]
// 너무 새 버전이 있으면 목록을 출력하고 종료 코드 1. 보안 패치로 예외가 필요하면 ALLOW에 이유와 함께 적어요.
import { readFileSync } from 'node:fs';

const MIN_DAYS = Number(process.argv[2] ?? 7);
// ADR 0003의 긴급 보안 예외: 공식 Next 16.5.2 보안 릴리스와 동일 버전 필수 배포물만.
// https://github.com/vercel/next.js/releases/tag/v16.5.2
const NEXT_16_5_2_SECURITY = '2026-12-15 Next.js 보안 릴리스 (High 5 / Moderate 3)';
/** 예외: "이름@버전": "이유" */
const ALLOW = {
  'next@16.5.2': NEXT_16_5_2_SECURITY,
  '@next/env@16.5.2': NEXT_16_5_2_SECURITY,
  '@next/swc-darwin-arm64@16.5.2': NEXT_16_5_2_SECURITY,
  '@next/swc-darwin-x64@16.5.2': NEXT_16_5_2_SECURITY,
  '@next/swc-linux-arm64-gnu@16.5.2': NEXT_16_5_2_SECURITY,
  '@next/swc-linux-arm64-musl@16.5.2': NEXT_16_5_2_SECURITY,
  '@next/swc-linux-x64-gnu@16.5.2': NEXT_16_5_2_SECURITY,
  '@next/swc-linux-x64-musl@16.5.2': NEXT_16_5_2_SECURITY,
  '@next/swc-win32-arm64-msvc@16.5.2': NEXT_16_5_2_SECURITY,
  '@next/swc-win32-x64-msvc@16.5.2': NEXT_16_5_2_SECURITY,
};

const lock = JSON.parse(readFileSync(new URL('../package-lock.json', import.meta.url), 'utf8'));
const pkgs = new Map();
for (const [path, meta] of Object.entries(lock.packages ?? {})) {
  if (!path || !meta.version || meta.link) continue;
  const name = path.slice(path.lastIndexOf('node_modules/') + 'node_modules/'.length);
  pkgs.set(`${name}@${meta.version}`, { name, version: meta.version });
}

const cutoff = Date.now() - MIN_DAYS * 864e5;
const tooNew = [];
const failed = [];
const list = [...pkgs.values()];
let i = 0;
async function worker() {
  while (i < list.length) {
    const { name, version } = list[i++];
    try {
      // 스코프 패키지(@scope/name)는 @를 남기고 나머지를 URL 인코딩 (/ → %2F)
      const path = name.startsWith('@') ? '@' + encodeURIComponent(name.slice(1)) : encodeURIComponent(name);
      const res = await fetch(`https://registry.npmjs.org/${path}`);
      if (!res.ok) throw new Error(String(res.status));
      const doc = await res.json();
      const t = doc.time?.[version];
      if (!t) throw new Error('no publish time');
      if (Date.parse(t) > cutoff && !ALLOW[`${name}@${version}`]) tooNew.push(`${name}@${version} (${t.slice(0, 10)})`);
    } catch (e) {
      failed.push(`${name}@${version}: ${e.message}`);
    }
  }
}
await Promise.all(Array.from({ length: 12 }, worker));

console.log(`checked ${list.length} packages, minimum age ${MIN_DAYS} days`);
if (failed.length) console.log('could not check:\n  ' + failed.join('\n  '));
if (tooNew.length) {
  console.log(`published within ${MIN_DAYS} days:\n  ` + tooNew.sort().join('\n  '));
  process.exit(1);
}
if (failed.length) process.exit(1);
console.log('ok');
