import type { NextConfig } from 'next';
import { X_ROBOTS_TAG } from './src/lib/crawl';

/**
 * 보안 설정 (ADR 0003, docs/security/threat-model.md)
 * - CSP는 요청마다 nonce가 필요해서 src/proxy.ts에서 붙여요. 나머지 보안 헤더는 여기서.
 * - 2026-10 공개된 Next.js 원격 코드 실행 취약점들의 표면을 줄이기 위해
 *   이미지 최적화를 끄고, `use cache`와 Server Actions는 쓰지 않아요 (16.4.1+에서 패치됨).
 */
const securityHeaders = [
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), interest-cohort=()' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
  // 검색엔진·AI 수집 봇에 색인·학습 금지 표시. 데이터 JSON(/data/*)에도 붙어요 (lib/crawl.ts)
  { key: 'X-Robots-Tag', value: X_ROBOTS_TAG },
];

const config: NextConfig = {
  // Docker packages server.js; Vercel continues to use its normal Next.js build.
  ...(process.env.DOCKER_BUILD === '1' ? { output: 'standalone' as const } : {}),
  reactStrictMode: true,
  // 응답에 프레임워크 이름(X-Powered-By)을 드러내지 않아요
  poweredByHeader: false,
  // 이미지 최적화 엔드포인트(/_next/image)를 열지 않아요
  images: { unoptimized: true },
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
};

export default config;
