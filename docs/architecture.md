# 아키텍처 — 하반기 공채 보드

2026-11-01 기준 실제로 돌아가는 구성을 정리한 문서입니다. 결정의 이유는 `docs/decisions/`의 ADR에, 위협과 대응은 `docs/security/threat-model.md`에 있습니다.

- 운영 주소: https://hiring-board-snowy.vercel.app
- 저장소: https://github.com/imhypeboy/hiring-board

---

## 1. 한눈에 보기

채용공고를 **두 갈래**로 모아 **정적 JSON 파일**로 저장소에 넣고, Vercel이 그 파일과 함께 Next.js 화면을 배포합니다. 아직 서버 DB는 없습니다.

```
[매일 08:00]
 ┌─ 민간 공고 ────────────────────────────────────────────────┐
 │ Claude 예약 작업(클라우드) → 채용 사이트 읽기 → Claude 아티팩트 DB │
 │                                      ↓ (내보내기, 지금은 수동)   │
 │                     scripts/import-artifact-export.mjs        │
 │                                      ↓                          │
 │                     public/data/postings.json, radar.json      │
 └──────────────────────────────────────────────────────────────┘
 ┌─ 공공기관 공고 ────────────────────────────────────────────┐
 │ GitHub Actions(alio.yml) → 공공데이터포털 API(알리오)          │
 │   → 거르기 → 검사(npm test·build) → public/data/alio.json 커밋 │
 └──────────────────────────────────────────────────────────────┘
                         ↓ main에 푸시
               Vercel 자동 배포 (Next.js)
                         ↓
         브라우저: /data/*.json 3개를 읽어 합쳐서 화면에 표시
```

---

## 2. 구성 요소

| 영역 | 무엇 | 어디서 돌아가나 |
|---|---|---|
| 화면 | Next.js 16 (App Router) + React 19 + TypeScript | Vercel |
| 보안 헤더 | `src/proxy.ts`(요청마다 CSP nonce), `next.config.ts`(HSTS 등) | Vercel |
| 데이터 | `public/data/*.json` 정적 파일 4개 | 저장소 → Vercel 정적 서빙 |
| 민간 공고 수집 | Claude 예약 작업 (매일 08:00 KST) | Claude 클라우드 |
| 민간 공고 원본 | Claude 아티팩트 DB (`postings`, `meta/radar`, 비공개 `apps`) | claude.ai |
| 공공기관 공고 수집 | `.github/workflows/alio.yml` + `scripts/fetch-alio.ts` (매일 08:00 KST) | GitHub Actions |
| 공공기관 원본 | 「재정경제부_공공기관 채용정보 조회서비스」 API | 공공데이터포털 |
| 품질·보안 검사 | `ci.yml`, `codeql.yml`, Dependabot | GitHub Actions |

---

## 3. 화면(프론트엔드)

### 3.1 요청 흐름

1. 브라우저가 페이지를 요청합니다.
2. `src/proxy.ts`가 요청마다 nonce를 만들고 CSP 헤더를 붙입니다. 인증 검사는 여기서 하지 않습니다.
3. `src/app/layout.tsx`가 nonce를 단 테마 스크립트를 넣습니다. 첫 화면이 깜빡이지 않도록 라이트/다크를 미리 정합니다.
4. `src/app/page.tsx` → `components/Board.tsx`가 화면을 그립니다.
5. 브라우저의 `hooks/useBoardData.ts`가 `/data/postings.json`, `/data/radar.json`, `/data/alio.json`을 동시에 읽습니다.
   - 민간 공고에는 데모 날짜 재생(`lib/demo.ts`)을 적용합니다. 스냅샷이 오래돼도 수집 당일처럼 보이게 하기 위해서입니다.
   - 공공기관 공고는 매일 새로 받으므로 그대로 붙입니다.
   - `alio.json`을 못 읽어도 민간 공고는 그대로 보입니다.

### 3.2 코드 층

```
components/  화면만 그림 (Header, SeasonPanel, AgendaList, PostFeed, NewPostsCard, NotificationSheet, Sheet, Toast)
hooks/       상태와 브라우저 API (useBoardData, useTheme, useNow, useReadSet)
lib/         순수 함수 + 테스트 (날짜·필터·정렬·마감 흐름·알림·테마·알리오 변환)
types/       Posting, Radar, Application 등 데이터 타입
```

- 계산은 모두 `lib/`의 순수 함수가 하고, 현재 시각은 `now` 인자로 받습니다. 그래서 테스트에서 시각을 고정할 수 있습니다.
- 날짜는 KST 기준으로 계산합니다. 테마만 보는 사람의 현지 시각을 씁니다(07~19시 라이트).
- 테마는 화면이 뜬 뒤(mount 후)에 계산합니다. Vercel 서버가 UTC라서, 서버에서 계산하면 하이드레이션 오류가 나기 때문입니다.

### 3.3 브라우저에만 저장하는 것

- `localStorage['board-theme']`: 수동으로 고른 테마와 유지 시각
- `localStorage['board-read']`: 읽은 알림
- 기기 간 동기화는 하지 않습니다.

---

## 4. 데이터 파이프라인 (ADR 0004)

### 4.1 민간 공고

| 단계 | 하는 일 | 상태 |
|---|---|---|
| 수집 | Claude 예약 작업이 잡코리아·사람인·캐치 등을 읽고 아티팩트 DB의 `postings`, `meta/radar`를 갱신 | 매일 08:00 자동 |
| 내보내기 | DB를 읽기만 해서 폴더로 저장 | **수동** (자동화 예정, ADR 0004 4단계) |
| 변환 | `npm run import:artifact <폴더>` → 허용 필드만 복사, https 아닌 url은 null, 샘플 제거 | 수동 |
| 반영 | PR → CI 통과 → 병합 → Vercel 배포 | 수동 |

웹을 읽는 수집 세션에는 GitHub 쓰기 권한을 주지 않습니다. 웹페이지에 숨은 지시가 있더라도 저장소까지 닿지 못하게 하기 위해서입니다.

### 4.2 공공기관 공고 (알리오)

`.github/workflows/alio.yml`이 매일 23:00 UTC(= 08:00 KST)에 실행됩니다. 수동 실행도 됩니다.

1. 비밀값 `ALIO_SERVICE_KEY`가 없으면 알림만 남기고 건너뜁니다.
2. `npm run fetch:alio`
   - `GET https://apis.data.go.kr/1051000/recruitment/list` (진행 중 공고, 100건씩, 최대 30쪽)
   - 연결 오류는 2번 더 시도하고, 오류 메시지에서는 키를 가립니다.
3. `src/lib/alio.ts`가 응답의 **이름 필드**로 거릅니다.
   - 근무지: 서울
   - 고용형태: 항목 중 `정규직`이 정확히 있어야 함. 제목에 기간제·계약직·일용직만 있으면 제외
   - 채용구분: 신입, 신입+경력
   - 학력: 대졸(4년) 또는 학력무관, 대체인력 제외
   - 직무: 정보통신 = 적합도 높음, 경영·회계·사무 = 보통, 나머지 제외
   - 최대 60건, 마감 빠른 순
4. 같은 작업 안에서 `npm test`(데이터 검사 포함)와 `npm run build`를 통과해야 다음 단계로 갑니다.
5. `public/data/alio.json`, `alio-meta.json`만 커밋하고 main에 푸시합니다. 다른 파일이 바뀌었으면 커밋하지 않고 실패합니다.
6. main 푸시 → Vercel이 배포합니다.

### 4.3 데이터 파일

| 파일 | 내용 | 갱신 |
|---|---|---|
| `postings.json` | 민간 공고 (최대 80건) | 내보내기 후 PR |
| `radar.json` | 민간 수집 마지막 시각(UTC)·출처 | 내보내기 후 PR |
| `alio.json` | 공공기관 공고 (최대 60건, id `alio-<번호>`) | 매일 08:00 자동 커밋 |
| `alio-meta.json` | 알리오 마지막 실행 시각·받은 건수·남긴 건수 | 매일 08:00 자동 커밋 |

### 4.4 들어오는 데이터 검사 (`src/lib/data.test.ts`)

모든 데이터는 이 테스트를 통과해야 배포됩니다.

- 건수 상한, id 형식·중복 없음
- `deadline`은 null 또는 `+09:00` ISO
- `url`은 null 또는 `https://`
- 깨진 글자(U+FFFD)·`\u` 이스케이프 없음
- 글자 수 상한, HTML 태그 금지
- 정해진 값만(고용형태·경력·적합도), 모르는 필드 금지, `sample`은 false

### 4.5 공개하지 않는 데이터

아티팩트 DB의 `apps`(개인 지원 기록)는 저장소에 절대 넣지 않습니다. 화면 코드는 지원 기록 구조를 다룰 수 있게 만들어 두었지만, 공개 사이트에서는 항상 빈 배열입니다.

---

## 5. 배포와 품질 관리

### 5.1 흐름

```
작업 브랜치 → PR ─┬─ CI (ci.yml)
                  ├─ CodeQL (codeql.yml)
                  └─ Vercel 미리보기 배포
              ↓ 모두 통과 + 사람 승인
            main 병합 → Vercel 운영 배포
```

### 5.2 CI (`ci.yml`)

`npm ci` → 패키지 7일 묵힘 검사(`check-release-age.mjs`) → `npm audit signatures` → `npm audit` → 타입 검사 → 테스트(Vitest 67개) → 빌드

### 5.3 공급망 보호

- `.npmrc`: `ignore-scripts=true`(설치 스크립트 실행 안 함), `save-exact=true`(정확한 버전 고정)
- 새 버전은 배포된 지 7일이 지나야 씁니다. 하위 의존성도 포함합니다.
- 런타임 의존성은 `next`, `react`, `react-dom` 3개뿐입니다.
- GitHub Action은 커밋 SHA로 고정합니다. 워크플로 기본 권한은 읽기이고, `alio.yml`에만 쓰기 권한을 줍니다.
- Dependabot: 7일 대기, minor·patch만 묶음 PR로, 메이저 업데이트는 하나씩 사람이 검토합니다.

### 5.4 런타임 보안

- CSP: 요청마다 nonce + `strict-dynamic`, `frame-ancestors 'none'`, 인라인 style 속성 금지
- 헤더: HSTS, `nosniff`, `X-Frame-Options: DENY`, Permissions-Policy, COOP
- 끈 기능: 이미지 최적화, `use cache`, Server Actions (2026-10 Next.js 취약점 대응)
- 화면 출력은 React 이스케이프만 쓰고 `dangerouslySetInnerHTML`은 쓰지 않습니다. 링크는 `safeUrl()`로 http(s)만 허용하고 외부 링크는 `noopener noreferrer`를 붙입니다.

### 5.5 비밀값

| 이름 | 위치 | 용도 |
|---|---|---|
| `ALIO_SERVICE_KEY` | GitHub 저장소 비밀값 | 공공데이터포털 API 인증키 |

---

## 6. 다음 단계 (아직 없음)

| 단계 | 내용 | 근거 |
|---|---|---|
| 내보내기 자동화 | 매일 08:40 아티팩트 DB를 읽기만 하는 예약 작업 → 데이터만 바꾸는 PR | ADR 0004 4단계 |
| 자체 DB | Neon Postgres + Drizzle, Route Handlers API, 수집 결과를 DB에 저장 | ADR 0003, 0004 5단계 |
| 로그인·지원 기록 | GitHub OAuth, 본인만 읽고 쓰는 `applications` | ADR 0003 |

---

## 7. 그림 요청용 프롬프트 (GPT에 그대로 붙여 넣기)

아래 블록을 통째로 복사해서 쓰면 됩니다.

```text
아래 시스템의 아키텍처 다이어그램을 그려 줘.

[스타일]
- 가로형(16:9), 흰 배경, 깔끔한 플랫 스타일. 그림자·그라데이션 없음
- 글자는 한국어, 굵은 제목 + 작은 설명
- 색은 4가지만: 회색(일반 상자), 진한 남색(핵심 경로), 주황(매일 08:00 자동 작업), 빨강 점선(보안 경계)
- 화살표에는 짧은 라벨(무엇이 오가는지)을 붙여 줘
- 아이콘은 단순한 선 아이콘(시계, 데이터베이스, 깃허브, 브라우저, 자물쇠) 정도만

[배치: 왼쪽 → 오른쪽 4개 열]

1열 "출처"
- 채용 사이트들 (잡코리아·사람인·캐치 등)
- 공공데이터포털 API (공공기관 채용정보, 알리오)

2열 "매일 08:00 수집" (주황 테두리, 시계 아이콘)
- 상자 A "Claude 예약 작업 (클라우드)": 채용 사이트를 읽어 공고 정리
  → 화살표 "공고 저장" → 상자 "Claude 아티팩트 DB (postings, radar / 비공개 apps)"
  → 화살표 점선 "내보내기 (지금은 수동)" → 3열 저장소
- 상자 B "GitHub Actions: ALIO daily": API 호출 → 조건 거르기(서울·정규직·신입·IT/사무, 기간제·계약직 제외) → 테스트·빌드 통과 시 커밋
  → 화살표 "alio.json 커밋" → 3열 저장소
- 상자 A와 저장소 사이에 빨강 점선 경계, 라벨 "웹을 읽는 세션은 GitHub 쓰기 권한 없음"
- 공공데이터포털 → 상자 B 화살표 라벨 "인증키는 GitHub 비밀값(자물쇠 아이콘)"

3열 "GitHub 저장소 (main)"
- 큰 상자 안에 데이터 파일 4개: postings.json, radar.json, alio.json, alio-meta.json
- 그 아래 작은 상자 "데이터 검사 data.test.ts: https만, HTML 태그 금지, 글자 수·건수 상한"
- 옆에 작은 상자 "CI · CodeQL · Dependabot (패키지 7일 묵힘, 액션 SHA 고정)"
- PR 흐름: "작업 브랜치 → PR → 검사 통과 + 사람 승인 → main"

4열 "서비스"
- 상자 "Vercel (Next.js 16 + React 19)": main 푸시 시 자동 배포
  - 내부 작은 상자 "proxy.ts: 요청마다 CSP nonce", "보안 헤더(HSTS 등)"
- 상자 "사용자 브라우저": /data/*.json 3개를 읽어 합침 → 마감 흐름·급한 마감·공고 목록(공공기관 필터)
  - 작은 메모 "테마: 07~19시 라이트, 그 외 다크 + 토글"
- 저장소 → Vercel 화살표 라벨 "main 푸시 → 자동 배포"
- Vercel → 브라우저 화살표 라벨 "HTML + JSON"

[하단 띠] "다음 단계(점선 상자)": 내보내기 자동화(08:40) → Neon Postgres + API → 로그인·지원 기록

제목: "하반기 공채 보드 — 시스템 아키텍처 (2026-11)"
```
