import { describe, expect, it } from 'vitest';
import robots from '../app/robots';
import { AI_CRAWLERS, X_ROBOTS_TAG } from './crawl';

describe('수집 봇 차단', () => {
  it('robots.txt: 모든 봇과 AI 봇 모두 사이트 전체 금지', () => {
    const rules = [robots().rules].flat();
    expect(rules).toContainEqual({ userAgent: '*', disallow: '/' });
    const ai = rules.find((r) => Array.isArray(r.userAgent));
    expect(ai?.disallow).toBe('/');
    expect(ai?.userAgent).toEqual(expect.arrayContaining(['GPTBot', 'ClaudeBot', 'CCBot', 'Google-Extended']));
    // allow 규칙이 끼어들어 금지를 뒤집지 않도록
    expect(rules.every((r) => !('allow' in r))).toBe(true);
  });
  it('헤더: 색인·학습 금지', () => {
    expect(X_ROBOTS_TAG).toMatch(/\bnoindex\b/);
    expect(X_ROBOTS_TAG).toMatch(/\bnoai\b/);
    expect(new Set(AI_CRAWLERS).size).toBe(AI_CRAWLERS.length);
  });
});
