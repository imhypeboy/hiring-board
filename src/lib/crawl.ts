// 검색엔진·AI 수집 봇 차단 규칙 (robots.txt와 X-Robots-Tag 헤더가 같은 값을 쓰도록 한곳에 모았어요).
// ⚠️ 규칙을 지키는 봇에만 효과가 있어요. 악의적인 수집은 막지 못하므로 이것만으로 보호된다고 보지 말 것.

/** AI 학습·답변용으로 알려진 수집 봇. 전체 차단(*)과 별개로 이름을 적어 두면, 봇별 규칙만 읽는 봇에도 적용돼요 */
export const AI_CRAWLERS = [
  'GPTBot',
  'ChatGPT-User',
  'OAI-SearchBot',
  'ClaudeBot',
  'Claude-User',
  'Claude-SearchBot',
  'anthropic-ai',
  'Google-Extended',
  'CCBot',
  'PerplexityBot',
  'Bytespider',
  'Applebot-Extended',
  'meta-externalagent',
  'Amazonbot',
  'cohere-ai',
] as const;

/** 모든 응답에 붙이는 헤더 값: 검색 결과·캐시·스니펫·AI 학습에 쓰지 말라는 표시 */
export const X_ROBOTS_TAG = 'noindex, nofollow, noarchive, nosnippet, noimageindex, noai, noimageai';

/** robots.txt 규칙: 모든 봇에 사이트 전체 금지 */
export function robotsRules() {
  return [
    { userAgent: '*', disallow: '/' },
    { userAgent: [...AI_CRAWLERS], disallow: '/' },
  ];
}
