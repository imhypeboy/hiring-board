import type { MetadataRoute } from 'next';
import { robotsRules } from '../lib/crawl';

/** /robots.txt — 검색엔진·AI 수집 봇에 사이트 전체 금지 (규칙은 lib/crawl.ts) */
export default function robots(): MetadataRoute.Robots {
  return { rules: robotsRules() };
}
