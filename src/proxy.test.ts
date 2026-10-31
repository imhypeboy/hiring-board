// CSP가 실수로 느슨해지지 않도록 지키는 테스트 (ADR 0003 ③, 위협 모델 T8)
import { describe, expect, it } from 'vitest';
import { buildCsp } from './proxy';

const directive = (csp: string, name: string) =>
  csp
    .split(';')
    .map((d) => d.trim())
    .find((d) => d === name || d.startsWith(name + ' '));

describe('CSP', () => {
  const prod = buildCsp('abc123', false);

  it('스크립트는 nonce + strict-dynamic만 허용', () => {
    expect(directive(prod, 'script-src')).toBe("script-src 'self' 'nonce-abc123' 'strict-dynamic'");
  });
  it("운영에서는 'unsafe-inline'·'unsafe-eval'이 어디에도 없음", () => {
    expect(prod).not.toContain("'unsafe-inline'");
    expect(prod).not.toContain("'unsafe-eval'");
  });
  it("개발 서버에서만 'unsafe-eval' 허용 (React 디버깅용)", () => {
    expect(directive(buildCsp('n', true), 'script-src')).toContain("'unsafe-eval'");
  });
  it('인라인 style 속성 금지, 프레임 삽입 금지, object 금지', () => {
    expect(directive(prod, 'style-src-attr')).toBe("style-src-attr 'none'");
    expect(directive(prod, 'frame-ancestors')).toBe("frame-ancestors 'none'");
    expect(directive(prod, 'object-src')).toBe("object-src 'none'");
    expect(directive(prod, 'base-uri')).toBe("base-uri 'none'");
  });
  it('외부 출처는 글꼴 CDN 하나뿐', () => {
    const hosts = prod.match(/https:\/\/[^\s;]+/g) ?? [];
    expect(new Set(hosts)).toEqual(new Set(['https://cdn.jsdelivr.net']));
  });
});
