// CLAUDE.md §7-4 데이터 무결성 검사: public/data/*.json이 규칙을 지키는지 확인해요
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Posting, Radar } from '../types';

const read = (p: string) => readFileSync(new URL(`../../public/data/${p}`, import.meta.url), 'utf8');
const postings = JSON.parse(read('postings.json')) as Posting[];
const radar = JSON.parse(read('radar.json')) as Radar;

describe('postings.json', () => {
  it('(a) 80건 이하', () => expect(postings.length).toBeLessThanOrEqual(80));
  it('(b) id 중복 없음, 형식 지킴', () => {
    const ids = postings.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[A-Za-z0-9_-]+$/);
  });
  it('(c) deadline은 null 또는 +09:00', () => {
    for (const p of postings) if (p.deadline !== null) expect(p.deadline, p.id).toMatch(/\+09:00$/);
  });
  it('(d) url은 https://', () => {
    for (const p of postings) expect(p.url, p.id).toMatch(/^https:\/\//);
  });
  it('(e) 한글 깨짐 없음 (U+FFFD, 손으로 쓴 \\u 이스케이프)', () => {
    const raw = read('postings.json');
    expect(raw).not.toContain('�');
    expect(raw).not.toMatch(/\\u[0-9a-fA-F]{4}/);
  });
  it('필드 값이 정해진 범위 안', () => {
    for (const p of postings) {
      expect(['높음', '보통', '낮음'], p.id).toContain(p.fit);
      expect(typeof p.isNew).toBe('boolean');
      expect(typeof p.sample).toBe('boolean');
    }
  });
});

describe('radar.json', () => {
  it('lastRun은 UTC ISO', () => {
    expect(radar.lastRun).toMatch(/Z$/);
    expect(Number.isNaN(new Date(radar.lastRun).getTime())).toBe(false);
  });
});
