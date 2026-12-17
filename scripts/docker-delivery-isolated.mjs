// Test-runner only. The repository, remote deployment, collector and production data are not edited.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFile, spawn } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { createServer, request } from 'node:http';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { promisify } from 'node:util';

const root = resolve(process.argv[2] ?? '.');
assert.ok(process.env.CI && process.env.GITHUB_RUN_ID && process.env.CHROME_BIN && process.argv[2],
  'Use the isolated GitHub Actions workflow; no local or production deploys are performed');
const require = createRequire(import.meta.url);
const { chromium } = require(join(root, 'browser/node_modules/playwright'));
const exec = promisify(execFile);
const name = 'hiring-board-handoff-' + process.env.GITHUB_RUN_ID;
const fixedNow = new Date('2026-12-17T04:00:00+09:00');
const marker = 'DOCKER-HANDOFF-CI-ONLY-20261217';
const files = ['postings.json', 'radar.json', 'alio.json', 'alio-meta.json'];
const digest = value => createHash('sha256').update(value).digest('hex');
const dataPath = (dir, file) => join(dir, 'public/data', file);
const docker = async (...args) => (await exec('docker', args)).stdout.trim();
const manifest = async dir => Object.fromEntries(await Promise.all(files.map(async f => [
  f, digest(await readFile(dataPath(dir, f))),
])));
const readRows = async (dir, f) => JSON.parse(await readFile(dataPath(dir, f), 'utf8'));

async function prepareFixture() {
  const baseline = join(root, 'baseline');
  const updated = join(root, 'updated');
  const before = await manifest(baseline);
  assert.deepEqual(await manifest(updated), before);
  assert.equal(JSON.parse(await readFile(join(baseline, 'package-lock.json'))).packages['node_modules/next'].version,
    process.env.EXPECTED_NEXT ?? '16.5.2', 'This exercise must use the expected security-patched Next runtime');
  const rows = await readRows(updated, 'postings.json');
  assert.ok(Array.isArray(rows) && rows.length);
  const index = rows.findIndex(p => typeof p.title === 'string' && !p.sample &&
    (p.deadline === null || Date.parse(p.deadline) > fixedNow.getTime()));
  assert.ok(index !== -1, 'Fixture requires at least one existing visible row in the pinned snapshot');
  const oldTitle = rows[index].title;
  assert.ok(!JSON.stringify(rows).includes(marker));
  rows[index] = { ...rows[index], title: oldTitle + ' ' + marker };
  await writeFile(dataPath(updated, 'postings.json'), JSON.stringify(rows, null, 2) + '\n');
  const after = await manifest(updated);
  assert.deepEqual(files.filter(f => before[f] !== after[f]), ['postings.json']);
  const original = await readRows(baseline, 'postings.json');
  assert.deepEqual(rows, original.map((p, i) => i === index ? { ...p, title: oldTitle + ' ' + marker } : p));
  console.log('VALID fixture: only a title on one existing row changed in the runner copy.');
  return { before, after, oldTitle, baseline, updated };
}

function dockerBuild(tag, directory, pull = false) {
  const args = ['build', '--progress=plain', '--tag', tag, ...(pull ? ['--pull'] : []), directory];
  return new Promise((resolveBuild, reject) => {
    const p = spawn('docker', args, { stdio: 'inherit' });
    p.once('error', reject);
    p.once('exit', code => code === 0 ? resolveBuild() : reject(new Error('Docker build exited ' + code)));
  });
}
const containers = [];
async function boot(tag, suffix) {
  const container = name + '-' + suffix;
  await docker('run', '--detach', '--name', container, '--publish', '127.0.0.1::3000', tag);
  containers.push(container);
  const binding = await docker('port', container, '3000/tcp');
  assert.match(binding, /^127\.0\.0\.1:\d+$/);
  const uid = Number(await docker('exec', container, 'id', '-u'));
  assert.ok(Number.isInteger(uid) && uid > 0, 'Container must run as non-root');
  const image = await docker('inspect', '--format', '{{.Image}}', container);
  const version = await docker('exec', container, 'node', '-p', "require('next/package.json').version");
  assert.equal(version, process.env.EXPECTED_NEXT ?? '16.5.2');
  const origin = 'http://' + binding;
  for (let attempt = 0; attempt < 40; attempt++) {
    try { if ((await fetch(origin, { signal: AbortSignal.timeout(1800) })).ok) {
      console.log('READY', suffix, image, 'uid=' + uid, 'Next=' + version);
      return { origin, image };
    } } catch { /* Wait for non-root Next process to bind its known port. */ }
    await delay(500);
  }
  throw new Error('Container failed HTTP readiness: ' + suffix);
}

class SnapshotMismatch extends Error {}
async function checkHttp(origin, expected) {
  const home = await fetch(origin + '/', { signal: AbortSignal.timeout(5000) });
  assert.equal(home.status, 200);
  assert.match(await home.text(), /공채 보드/);
  assert.ok(home.headers.has('content-security-policy'));
  const robots = await fetch(origin + '/robots.txt', { signal: AbortSignal.timeout(5000) });
  assert.equal(robots.status, 200);
  await robots.text();
  for (const file of files) {
    const response = await fetch(origin + '/data/' + file, { signal: AbortSignal.timeout(5000) });
    assert.ok(response.ok, file + ': HTTP ' + response.status);
    const body = Buffer.from(await response.arrayBuffer());
    if (digest(body) !== expected[file]) throw new SnapshotMismatch(file + ' SHA-256 does not match staged data');
    const data = JSON.parse(body);
    assert.equal(Array.isArray(data), file === 'postings.json' || file === 'alio.json');
  }
}

const hop = new Set(['connection', 'proxy-connection', 'keep-alive', 'transfer-encoding', 'upgrade', 'te', 'trailer']);
const endToEnd = headers => Object.fromEntries(Object.entries(headers).filter(([k]) => !hop.has(k)));
let active;
const frontDoor = createServer((req, res) => {
  const chosen = active; // single in-memory pointer; intentionally not a hosting solution
  if (!chosen) { res.writeHead(503).end(); return; }
  if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405).end(); return; }
  const destination = new URL(chosen.origin);
  const upstream = request({ hostname: destination.hostname, port: destination.port, method: req.method,
    path: req.url, headers: { ...endToEnd(req.headers), host: destination.host }, agent: false }, reply => {
    res.writeHead(reply.statusCode, { ...endToEnd(reply.headers), 'x-handoff-ci-image': chosen.image });
    reply.pipe(res);
  });
  upstream.on('error', () => {
    if (!res.headersSent) res.writeHead(502).end();
    else res.destroy();
  });
  upstream.setTimeout(8000, () => upstream.destroy());
  upstream.end();
});

async function checkBrowser(browser, origin, oldTitle, updated) {
  const context = await browser.newContext();
  try {
    await context.route('**/*', route => {
      if (new URL(route.request().url()).origin === origin) return route.continue();
      return route.abort();
    });
    const page = await context.newPage();
    const faults = [];
    page.on('pageerror', e => faults.push(e.message));
    await page.clock.setFixedTime(fixedNow);
    const r = await page.goto(origin + '/', { waitUntil: 'domcontentloaded', timeout: 15000 });
    assert.equal(r.status(), 200);
    await page.getByRole('heading', { name: /채용공고 [1-9]\d*건/ }).waitFor({ timeout: 15000 });
    const search = page.getByRole('searchbox', { name: '공고 검색' });
    await search.fill(updated ? marker : oldTitle);
    await page.getByRole('heading', { name: updated ? /^검색 결과 1건$/ : /^검색 결과 [1-9]\d*건$/ }).waitFor();
    await page.locator('.pcard-title').filter({ hasText: updated ? marker : oldTitle }).first().waitFor();
    if (!updated) {
      await search.fill(marker);
      await page.getByRole('heading', { name: /^검색 결과 0건$/ }).waitFor();
    }
    assert.deepEqual(faults, []);
  } finally {
    await context.close();
  }
}
async function checkActive(origin, image, expected) {
  await checkHttp(origin, expected);
  const r = await fetch(origin + '/', { signal: AbortSignal.timeout(5000) });
  assert.equal(r.headers.get('x-handoff-ci-image'), image);
  await r.text();
}

async function validateAndPromote(browser, candidate, expected, title, updated) {
  await checkHttp(candidate.origin, expected);
  await checkBrowser(browser, candidate.origin, title, updated);
  active = candidate; // validate first; a rejected candidate never touches this pointer.
}
let browser;
try {
  const { before, after, oldTitle, baseline, updated } = await prepareFixture();
  browser = await chromium.launch({ executablePath: process.env.CHROME_BIN, headless: true });
  await new Promise((ready, reject) => {
    frontDoor.once('error', reject);
    frontDoor.listen(0, '127.0.0.1', ready);
  });
  const main = 'http://127.0.0.1:' + frontDoor.address().port;
  const oldTag = name + ':baseline', nextTag = name + ':updated';
  await dockerBuild(oldTag, baseline, true);
  const previous = await boot(oldTag, 'baseline');
  await validateAndPromote(browser, previous, before, oldTitle, false);
  await checkActive(main, previous.image, before);
  await checkBrowser(browser, main, oldTitle, false);
  console.log('ACTIVE baseline:', previous.image, before['postings.json']);

  const build = dockerBuild(nextTag, updated);
  // While the new image builds, the stable loopback URL still points to baseline.
  await Promise.all([build, checkActive(main, previous.image, before)]);
  const candidate = await boot(nextTag, 'updated');
  assert.notEqual(candidate.image, previous.image);
  await checkActive(main, previous.image, before);
  await validateAndPromote(browser, candidate, after, oldTitle, true);
  await checkActive(main, candidate.image, after);
  await checkBrowser(browser, main, oldTitle, true);
  console.log('PROMOTED new image after HTTP, 4 snapshot hashes and Chromium search:', candidate.image, after['postings.json']);

  // Simulate a deployment candidate that starts but contains the old snapshot.
  // It is a separate candidate container on its own loopback port.
  const stale = await boot(oldTag, 'stale-candidate');
  await checkHttp(stale.origin, before);
  await assert.rejects(() => validateAndPromote(browser, stale, after, oldTitle, true), {
    constructor: SnapshotMismatch, message: /postings\.json SHA-256/,
  });
  await checkActive(main, candidate.image, after);
  await checkBrowser(browser, main, oldTitle, true);
  console.log('REJECTED stale candidate: previously active image and updated search still served:', candidate.image);

  await validateAndPromote(browser, previous, before, oldTitle, false);
  await checkActive(main, previous.image, before);
  await checkBrowser(browser, main, oldTitle, false);
  console.log('RESTORED original immutable image and snapshot through the same URL:', previous.image, before['postings.json']);
} catch (error) {
  for (const c of containers) {
    try { console.error(c, await docker('logs', '--tail', '20', c)); } catch {}
  }
  throw error;
} finally {
  if (browser) await browser.close();
  frontDoor.closeAllConnections();
  if (frontDoor.listening) await new Promise(resolveClose => frontDoor.close(resolveClose));
  await Promise.allSettled(containers.map(c => docker('rm', '-f', c)));
}
