import { NextResponse, type NextRequest } from 'next/server';

/**
 * 요청마다 CSP nonce를 만들어 페이지 응답에 붙여요 (ADR 0003 ③).
 * ⚠️ 인증·권한 검사는 여기서 하지 않아요. 프록시(옛 미들웨어)가 우회돼도 데이터가 안전하도록
 *    권한 검사는 데이터 접근 계층(DAL)에서 매 호출마다 해요 (ADR 0003 ②, CVE-2025-29927).
 */
const FONT_ORIGIN = 'https://cdn.jsdelivr.net';

export function buildCsp(nonce: string, isDev: boolean): string {
  return [
    "default-src 'self'",
    // strict-dynamic: nonce가 붙은 스크립트가 불러온 스크립트만 허용. 'self'는 구형 브라우저용 대비
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ''}`,
    `style-src 'self' 'nonce-${nonce}' ${FONT_ORIGIN}`,
    // 인라인 style 속성은 쓰지 않아요 (컴포넌트에서 모두 클래스로)
    "style-src-attr 'none'",
    `font-src 'self' ${FONT_ORIGIN}`,
    "img-src 'self' data:",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    'upgrade-insecure-requests',
  ].join('; ');
}

export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const csp = buildCsp(nonce, process.env.NODE_ENV === 'development');

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set('Content-Security-Policy', csp);
  return response;
}

export const config = {
  matcher: [
    {
      // API·정적 파일·데이터 JSON은 HTML이 아니라 nonce가 필요 없어요
      source: '/((?!api|_next/static|_next/image|data/|favicon.ico).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
};
