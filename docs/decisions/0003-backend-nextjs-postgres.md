# 0003. 백엔드: Next.js(App Router) + Neon Postgres + Drizzle, 보안을 설계 단계부터

- 상태: 제안 (2026-11-01). 0단계(이 문서) 병합 후 1단계부터 착수
- 관련: [위협 모델](../security/threat-model.md), [ADR 0001](0001-vite-react-typescript.md)

## 배경

지금 이 저장소에는 백엔드가 없다.

| 부분 | 현재 | 한계 |
|---|---|---|
| 화면 | Vite 빌드를 GitHub Pages에 정적 배포 | — |
| 데이터 | `public/data/postings.json` 스냅샷 | 자동 갱신 없음. "날짜 재생"으로 최신처럼 보이게만 함 |
| 수집 | Claude 예약 작업이 매일 Claude 아티팩트 DB에 씀 | 이 저장소와 연결 안 됨 |
| 지원 기록 | 원본 아티팩트에만 존재 | 개인 데이터라 공개 저장소에 둘 수 없어 데모에서 제외 |

목표는 (1) 공고가 매일 실제로 갱신되고 (2) 본인만 지원 기록을 읽고 쓰며 (3) 수집 결과를 서버에서 검증하는 것이다.
포트폴리오 관점에서 "백엔드까지 직접 구현하는 프론트엔드 개발자"를 보여줄 수 있어야 한다.

## 결정

**Next.js(App Router) + Route Handlers + Neon Postgres + Drizzle ORM, Vercel 배포.** 보안 규칙은 마지막 단계가 아니라 1단계부터 적용한다.

```
[브라우저] ── HTTPS ──> [Vercel: Next.js]
                          ├─ 화면 (지금 React 컴포넌트·src/lib 재사용)
                          ├─ Route Handlers (/api/...)   ← 모든 쓰기는 여기로만
                          └─ 데이터 접근 계층(DAL): 매 호출마다 권한 검사 → Drizzle
                                   │ (DB 역할별 최소 권한)
                                   ▼
                          [Neon Postgres]
                                   ▲
[Claude 예약 수집 작업] ── POST /api/ingest/postings (Bearer 토큰)
[Vercel Cron] ── 정리 작업 (7일 지난 공고 삭제, 80건 상한)
```

- 비로그인 방문자: 공고 읽기만 (지금 공개 데모와 동일)
- 본인: GitHub 로그인 후 지원 기록 읽기·쓰기. 허용 목록의 GitHub **숫자 ID** 하나만 통과

### 데이터 모델 (초안)

- `postings`: CLAUDE.md §3.1 필드 + `created_at`, `updated_at`, `last_seen_at`. PK `id`(`출처-공고번호`)
- `radar_runs`: `id`, `started_at`, `finished_at`, `sources_ok[]`, `sources_failed[]`, `added`, `removed`
- `applications`, `application_events`: §3.3. 모든 행에 `owner_id`
- 규칙(§4.2)은 DB 제약으로도 건다: `deadline`은 `timestamptz`, `url`은 `CHECK (url LIKE 'https://%')`, `fit`은 enum

## 보안 원칙

최근 사고는 크게 두 갈래였고, 둘 다 이 스택(Node.js + Next.js + npm)에 직접 해당한다.

- **프레임워크 취약점**: Next.js 미들웨어 인증 우회(CVE-2025-29927, 2025-03), React Server Components 원격 코드 실행(CVE-2025-55182, 2025-12)
- **npm 공급망 공격**: 인기 패키지(chalk, debug 등) 관리자 계정 탈취로 악성 버전 배포(2025-09), 설치 스크립트로 퍼지는 자기 복제 웜 Shai-Hulud(2025-09, 2025-11)

> 영향 버전과 패치 상태는 각 단계 착수 시점에 공식 권고문으로 다시 확인한다.
>
> **1단계 착수 시 확인 (2026-11-01)**: 2026-10-22에 Next.js `use cache` 원격 코드 실행(critical), 이미지 최적화 원격 코드 실행(critical), Server Actions 서비스 거부(high, CVE-2026-94482)가 공개됐다(모두 16.4.1에서 패치). 16.4.3을 쓰고, 추가로 이미지 최적화를 끄고 `use cache`·Server Actions를 쓰지 않는다. Next.js 16에서는 미들웨어 파일이 `proxy.ts`로 바뀌었다.

### ① 공급망

- `package-lock.json` 커밋, CI는 `npm ci`만. 의존성 버전은 `^` 없이 정확히 고정
- 런타임 의존성 최소화 (목표: `next`, `react`, `react-dom`, `drizzle-orm`, DB 드라이버, `zod`, 인증 라이브러리)
- `.npmrc`에 `ignore-scripts=true`. 설치 스크립트가 꼭 필요한 패키지는 목록으로 관리하고 개별 실행
- Dependabot `cooldown`: 새 버전은 **최소 7일 묵힌 뒤** 반영. 탈취 버전은 대개 그 안에 발견·회수된다. 단 보안 권고가 붙은 패치는 예외로 즉시
- 7일 규칙은 **하위 의존성까지** 적용한다. 직접 고른 버전만 지켜도 하위 의존성은 설치 시점 최신으로 들어오기 때문이다 (1단계에서 23개 발견). 잠금 파일은 `npm install --before=<7일 전>`으로 만들고, CI의 `scripts/check-release-age.mjs`가 전체를 검사한다
- CI: `npm audit signatures`(레지스트리 서명·출처 확인), OSV 스캐너, CodeQL
- GitHub Actions는 태그 대신 **커밋 SHA로 고정**, 워크플로 권한은 기본 `contents: read`
- 저장소: 비밀값 스캔 + 푸시 차단, `main` 브랜치 보호(PR·CI 통과 필수)

### ② 프레임워크

- **인증·권한을 미들웨어에 맡기지 않는다.** 미들웨어는 리다이렉트 같은 편의 기능에만 쓰고, 모든 데이터 접근은 DAL을 지나며 거기서 매번 세션과 소유자를 검사한다 (미들웨어가 우회돼도 데이터는 안전)
- 쓰기는 Server Actions 대신 **Route Handlers로만** 연다. 서버 진입점을 목록으로 셀 수 있어야 한다
- 서버 컴포넌트에서 DB 객체를 그대로 클라이언트로 넘기지 않는다. DAL이 화면용 DTO만 반환
- `import 'server-only'`로 DAL·DB 코드가 클라이언트 번들에 섞이지 않게 막는다
- Next.js·React 보안 패치는 ①의 묵히는 규칙 예외로 즉시 적용

### ③ 입력·출력

- 모든 요청 본문·쿼리·경로 매개변수를 zod로 검증. 수집 API는 지금 `data.test.ts`의 규칙(80건, ID 형식, `+09:00`, `https://`, 깨진 문자)을 서버에서 강제
- DB는 Drizzle 매개변수 바인딩만. 문자열 SQL 조립 금지 (`sql.raw` 금지 규칙을 린트로)
- 보안 헤더: CSP(nonce), HSTS, `frame-ancestors 'none'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`
- 출력: React 자동 이스케이프, `dangerouslySetInnerHTML` 금지, 링크는 `safeUrl()`
- 오류 응답에 스택·SQL·내부 경로를 담지 않는다

### ④ 인증·권한

- Auth.js + GitHub OAuth. 세션 쿠키 `HttpOnly`, `Secure`, `SameSite=Lax`
- 허용 목록은 GitHub **숫자 사용자 ID** (이름은 바뀔 수 있음)
- DB 역할 분리
  - `app`: `postings` SELECT, 본인 `applications`·`application_events` CRUD
  - `ingest`: `postings` INSERT/UPDATE, `radar_runs` INSERT만
  - `migrator`: 스키마 변경 (CI 마이그레이션에서만 사용)
- 지원 기록은 DAL 검사에 더해 Postgres RLS(`owner_id = current_setting(...)`)로 이중 방어 검토

### ⑤ 수집 API

- `POST /api/ingest/postings`, `Authorization: Bearer <32바이트 랜덤>`. 상수 시간 비교, 토큰은 주기적으로 교체
- 본문 크기 제한, 호출 횟수 제한, `id` 기준 upsert(멱등)
- 한 번의 수집 = 하나의 트랜잭션. 검증 실패 시 전체 거부하고 `radar_runs`에 실패 기록
- 정리 작업(`/api/cron/cleanup`)은 Vercel Cron의 `CRON_SECRET`으로만 호출 가능

### ⑥ 비밀값·개인정보·운영

- 비밀값은 Vercel 환경변수에만. `.env.local`은 `.gitignore`, 예시는 `.env.example`(값 없이)
- 지원 기록·메모는 로그에 남기지 않음. 로그에는 요청 ID·경로·상태 코드만
- Neon 특정 시점 복구(PITR) 백업

## 단계

| 단계 | 내용 | 완료 기준 |
|---|---|---|
| 0 | 이 ADR + [위협 모델](../security/threat-model.md) | 문서 PR 병합 |
| 1 | Next.js 이전(화면 동일), Vercel 배포·PR 미리보기, ①·③의 헤더 적용 | 현재 화면과 일치, 테스트 39개 통과, 보안 헤더 확인 — **코드 완료, Vercel 연결 대기** |
| 2 | Neon + Drizzle 스키마·마이그레이션, JSON을 초기 데이터로, 공고 읽기 API, 날짜 재생 삭제 | 화면이 DB에서 읽음, PR마다 Neon 브랜치 DB로 통합 테스트 |
| 3 | GitHub 로그인, DAL, 지원 기록 CRUD, 지원 현황 화면 | "비로그인·다른 계정은 지원 기록을 읽지 못한다"를 자동 테스트로 확인 |
| 4 | 수집 API, 정리 작업, `radar_runs` | 테스트 데이터로 수집 → 검증 → 저장 확인, 잘못된 데이터 거부 확인 |
| 5 | Claude 예약 작업이 새 API로 쓰도록 전환 (**저장소 주인이 Claude 앱에서 직접**) | 다음 날 아침 실제 공고 반영 |

## 대안

- **A. Supabase(Postgres + Auth + RLS)**: 가장 빠르고 운영 부담이 적다. 다만 API를 직접 구현하지 않아 "백엔드를 직접 설계·구현했다"를 보여주기 어렵다.
- **정적 프론트(Vite 유지) + 별도 경량 API(Hono 등)**: 서버 진입점이 가장 적어 공격면은 작다. 대신 저장소·배포가 둘로 나뉘고, 업계에서 많이 쓰는 Next.js 풀스택 경험을 보여주기 어렵다. Next.js에서 큰 보안 사고가 반복되면 이 안으로 옮길 수 있도록, 화면 코드와 DAL을 프레임워크에 묶지 않는다.
- **PHP 등 다른 런타임**: 이 프로젝트의 강점(TypeScript 타입 공유, 기존 React 코드 재사용)을 잃는다.

## 결과와 비용

- Vercel Hobby(개인 비상업용)와 Neon 무료 요금제 범위에서 시작
- GitHub Pages 주소는 새 주소로 안내하는 페이지로 남긴다
- Vercel·Neon 계정 생성, 비밀값 등록, Claude 예약 작업 전환은 저장소 주인이 직접 한다
