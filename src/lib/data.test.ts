// CLAUDE.md §7-4 데이터 무결성 검사: public/data/*.json이 규칙을 지키는지 확인해요.
// 데이터는 매일 자동으로 들어오므로(ADR 0004) 이 검사를 통과해야만 배포돼요.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Posting, Radar } from '../types';

const path = (p: string) => new URL(`../../public/data/${p}`, import.meta.url);
const read = (p: string) => readFileSync(path(p), 'utf8');

const FILES: { file: string; max: number; idPrefix?: RegExp }[] = [
  { file: 'postings.json', max: 80 },
  { file: 'alio.json', max: 60, idPrefix: /^alio-\d+$/ },
];

const KIND = ['정규직', '계약직', '채용연계형 인턴', '인턴'];
const CAREER = ['신입', '경력', '신입·경력', '경력무관'];
const TEXT_MAX: Record<string, number> = { company: 80, title: 200, source: 40 };

for (const { file, max, idPrefix } of FILES) {
  if (!existsSync(path(file))) continue; // alio.json은 인증키를 등록하기 전에는 없을 수 있어요
  const raw = read(file);
  const postings = JSON.parse(raw) as Posting[];

  describe(file, () => {
    it(`(a) ${max}건 이하`, () => expect(postings.length).toBeLessThanOrEqual(max));
    it('(b) id 중복 없음, 형식 지킴', () => {
      const ids = postings.map((p) => p.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const id of ids) expect(id).toMatch(idPrefix ?? /^[A-Za-z0-9_-]+$/);
    });
    it('(c) deadline은 null 또는 +09:00', () => {
      for (const p of postings) if (p.deadline !== null) expect(p.deadline, p.id).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+09:00$/);
    });
    it('(d) url은 없거나(null) https://', () => {
      for (const p of postings) if (p.url !== null) expect(p.url, p.id).toMatch(/^https:\/\/[^\s<>"']+$/);
    });
    it('(e) 한글 깨짐 없음 (U+FFFD, 손으로 쓴 \\u 이스케이프)', () => {
      expect(raw).not.toContain('�');
      expect(raw).not.toMatch(/\\u[0-9a-fA-F]{4}/);
    });
    it('(f) 텍스트는 글자 수 상한 안이고 HTML 태그가 없음', () => {
      for (const p of postings)
        for (const [k, limit] of Object.entries(TEXT_MAX)) {
          const v = String(p[k as keyof Posting] ?? '');
          expect(v.trim().length, `${p.id}.${k}`).toBeGreaterThan(0);
          expect(v.length, `${p.id}.${k}`).toBeLessThanOrEqual(limit);
          expect(v, `${p.id}.${k}`).not.toMatch(/<[a-z/!]/i);
        }
    });
    it('필드 값이 정해진 범위 안이고 모르는 필드가 없음', () => {
      const allowed = new Set(['id', 'company', 'title', 'kind', 'career', 'fit', 'deadline', 'url', 'source', 'isNew', 'sample']);
      for (const p of postings) {
        expect(['높음', '보통', '낮음'], p.id).toContain(p.fit);
        expect(KIND, p.id).toContain(p.kind);
        expect(CAREER, p.id).toContain(p.career);
        expect(typeof p.isNew).toBe('boolean');
        expect(p.sample, p.id).toBe(false);
        for (const k of Object.keys(p)) expect(allowed.has(k), `${p.id}: ${k}`).toBe(true);
      }
    });
  });
}

describe('radar.json', () => {
  const radar = JSON.parse(read('radar.json')) as Radar;
  it('lastRun은 UTC ISO', () => {
    expect(radar.lastRun).toMatch(/Z$/);
    expect(Number.isNaN(new Date(radar.lastRun).getTime())).toBe(false);
  });
});
