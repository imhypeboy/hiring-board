/**
 * http(s) 링크만 통과. 링크를 만들 때 항상 사용해요.
 * (React는 텍스트를 자동 이스케이프하므로 기존 esc()는 필요 없어요. dangerouslySetInnerHTML은 쓰지 않아요.)
 */
export function safeUrl(u: unknown): string | null {
  if (u == null || u === '') return null;
  try {
    const x = new URL(String(u));
    return x.protocol === 'https:' || x.protocol === 'http:' ? x.href : null;
  } catch {
    return null;
  }
}

/** 외부 링크 공통 속성 */
export const EXTERNAL = { target: '_blank', rel: 'noopener noreferrer' } as const;
