// 아티팩트 DB → 저장소 변환의 정리 규칙 (scripts/import-artifact-export.mjs, CLAUDE.md §4.2)
import { describe, expect, it } from 'vitest';
// @ts-expect-error 타입 선언이 없는 스크립트예요
import { MAX_POSTINGS, normalizeCareer, problemOf, tidyPostings, toRepoPosting } from '../../scripts/import-artifact-export.mjs';

const now = new Date('2026-12-14T09:00:00+09:00');
const post = (id: string, over: Record<string, unknown> = {}) =>
  toRepoPosting(id, {
    company: `회사 ${id}`, title: `공고 ${id}`, kind: '정규직', career: '신입', fit: '높음',
    deadline: '2026-12-20T23:59:00+09:00', url: 'https://example.com/1', source: '잡코리아', isNew: false, sample: false, ...over,
  });
const ids = (list: { id: string }[]) => list.map((p) => p.id);

describe('tidyPostings', () => {
  it('마감이 7일 넘게 지난 공고만 빼요', () => {
    const list = [
      post('old', { deadline: '2026-12-06T23:59:00+09:00' }),
      post('recent', { deadline: '2026-12-08T23:59:00+09:00' }),
      post('always', { deadline: null }),
    ];
    expect(ids(tidyPostings(list, now)).sort()).toEqual(['always', 'recent']);
  });

  it('같은 회사·같은 제목은 마감이 더 늦은 하나만 남겨요', () => {
    const same = { company: '나우시큐리티', title: '정보보안 채용' };
    const list = [post('a', { ...same, deadline: '2026-12-10T23:59:00+09:00' }), post('b', { ...same, deadline: '2026-12-31T23:59:00+09:00' })];
    expect(ids(tidyPostings(list, now))).toEqual(['b']);
  });

  it('80건을 넘으면 마감 지난 공고부터 빼고, 적합도 높음과 임박한 공고를 남겨요', () => {
    const many = Array.from({ length: MAX_POSTINGS - 1 }, (_, i) => post(`n${i}`));
    const list = [...many, post('closed', { deadline: '2026-12-13T23:59:00+09:00' }), post('mid', { fit: '보통' }), post('soon', { deadline: '2026-12-14T23:59:00+09:00' })];
    const kept = ids(tidyPostings(list, now));
    expect(kept).toHaveLength(MAX_POSTINGS);
    expect(kept[0]).toBe('soon');
    expect(kept).not.toContain('closed');
    expect(kept).not.toContain('mid');
  });
});

describe('값 맞추기', () => {
  it('뜻이 분명한 경력 표기만 정해진 값으로 바꿔요', () => {
    expect(normalizeCareer('경력(3년 이상)')).toBe('경력');
    expect(normalizeCareer('신입·경력무관')).toBe('경력무관');
    expect(normalizeCareer('신입·경력')).toBe('신입·경력');
  });

  it('모르는 값은 추측하지 않고 이유를 돌려줘요', () => {
    expect(problemOf(post('ok'))).toBeNull();
    expect(problemOf(post('x', { career: '인턴 경험자' }))).toBe('career=인턴 경험자');
    expect(problemOf(post('y', { deadline: '2026-12-20' }))).toBe('deadline=2026-12-20');
  });
});
