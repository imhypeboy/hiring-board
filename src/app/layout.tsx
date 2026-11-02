import type { Metadata, Viewport } from 'next';
import { headers } from 'next/headers';
import type { ReactNode } from 'react';
import { THEME_INIT_SCRIPT } from '../lib/theme-script';
import '../styles/global.css';

export const metadata: Metadata = {
  title: '하반기 공채 보드',
  description: '신입 공채 공고를 마감 순으로 추적하는 대시보드',
  // 검색 결과에 올리지 않아요 (X-Robots-Tag 헤더와 같은 뜻을 HTML에도)
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

const FONT_CSS =
  'https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css';

export default async function RootLayout({ children }: { children: ReactNode }) {
  // proxy.ts가 요청마다 만든 nonce. CSP가 이 nonce가 붙은 인라인 스크립트만 허용해요
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  return (
    // 테마 스크립트가 React보다 먼저 data-theme을 바꾸므로 html 속성 불일치는 의도된 것
    <html lang="ko" suppressHydrationWarning>
      <head>
        {/* 고정 문자열이라 dangerouslySetInnerHTML 금지 규칙의 유일한 예외 (사용자 데이터 없음) */}
        <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <link rel="preconnect" href="https://cdn.jsdelivr.net" crossOrigin="" />
        <link rel="stylesheet" href={FONT_CSS} />
      </head>
      <body>{children}</body>
    </html>
  );
}
