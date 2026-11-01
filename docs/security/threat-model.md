# 위협 모델 — 공채 보드 백엔드

- 기준: [ADR 0003](../decisions/0003-backend-nextjs-postgres.md) 구조 (Next.js + Neon Postgres, Vercel)
- 작성: 2026-11-01. 단계가 끝날 때마다 "남은 위험"을 갱신한다

## 1. 지켜야 할 것

| 자산 | 민감도 | 이유 |
|---|---|---|
| 지원 기록(`applications`, `application_events`) | 높음 | 지원 회사·결과·메모·메일 링크 등 개인 정보 |
| 세션 쿠키, GitHub OAuth 비밀값 | 높음 | 탈취되면 본인 행세 |
| 수집 토큰, DB 접속 문자열 | 높음 | 탈취되면 공고를 오염시키거나 DB 전체 접근 |
| 공고(`postings`) | 낮음~중간 | 공개 데이터지만, 오염되면 악성 링크를 방문자에게 보여줄 수 있음 |
| 서비스 가용성 | 낮음 | 개인용. 무료 요금제 한도 소진 정도 |

## 2. 신뢰 경계

```
 인터넷(누구나) ──①──> Next.js 화면/API ──③──> Postgres
 Claude 수집 작업 ──②──┘          │
 GitHub OAuth   <──────────────────┘
 npm 레지스트리·GitHub Actions ──④──> 빌드 결과물
```

① 공개 요청 ② 수집 API(토큰) ③ DB 연결(역할별 권한) ④ 공급망(의존성·CI)

## 3. 위협과 대응

| # | 위협 | 경계 | 대응 | 단계 |
|---|---|---|---|---|
| T1 | 비로그인·다른 계정이 지원 기록을 읽거나 수정 | ① | DAL에서 매 호출 세션·소유자 검사, 미들웨어에 의존하지 않음, Postgres RLS 이중 방어, 자동 권한 테스트 | 3 |
| T2 | 미들웨어 우회 같은 프레임워크 인증 취약점 (예: CVE-2025-29927) | ① | T1과 동일. 권한 검사를 데이터 바로 앞에 둠 | 1~3 |
| T3 | 서버 컴포넌트·프레임워크 기능의 원격 코드 실행 (예: CVE-2025-55182, 2026-10 `use cache`·이미지 최적화 RCE) | ① | Next.js·React 보안 패치 즉시 적용, 쓰지 않는 기능은 끔(이미지 최적화, `use cache`, Server Actions), 쓰기는 Route Handlers로만, 서버 진입점 목록 관리 | 1~ |
| T4 | 탈취된 npm 패키지·설치 스크립트 웜 (예: 2025-09 chalk/debug, Shai-Hulud) | ④ | 정확한 버전 고정, `npm ci`, `ignore-scripts=true`, 새 버전 7일 묵힘, `npm audit signatures`, 최소 의존성 | 1~ |
| T5 | 탈취된 GitHub Action이 비밀값 유출 | ④ | Action을 커밋 SHA로 고정, 워크플로 기본 권한 `contents: read`, 비밀값은 배포 작업에만 | 1~ |
| T6 | 수집 토큰 유출 → 악성 공고(피싱 링크) 주입 | ② | 토큰 상수 시간 비교·주기 교체, zod 검증(`https://`만), 호출 횟수 제한, `radar_runs` 감사 기록, 화면은 `safeUrl()` | 4 |
| T7 | SQL 인젝션 | ③ | Drizzle 매개변수 바인딩만, `sql.raw` 금지 린트 | 2~ |
| T8 | XSS (공고 제목·회사명에 스크립트) | ① | React 자동 이스케이프, `dangerouslySetInnerHTML` 금지, nonce 기반 CSP | 1~ |
| T9 | CSRF로 지원 기록 변경 | ① | `SameSite=Lax` 쿠키, 쓰기 API는 JSON 본문 + Origin 검사 | 3 |
| T10 | 앱 DB 계정 탈취 후 테이블 삭제·구조 변경 | ③ | DB 역할 분리(`app`/`ingest`/`migrator`), 앱 역할에 DDL·DELETE 권한 최소화, PITR 백업 | 2 |
| T11 | 비밀값 커밋 | ④ | `.gitignore`, GitHub 비밀값 스캔·푸시 차단, `.env.example`은 값 없이 | 1~ |
| T12 | 로그·오류 응답으로 개인정보 노출 | ① | 로그에는 요청 ID·경로·상태만, 오류 응답에 스택·SQL 금지 | 2~ |
| T13 | 정리 작업 엔드포인트를 외부에서 호출해 데이터 삭제 | ① | `CRON_SECRET` 검사, 삭제 규칙(7일·80건·`fromPost` 보존)을 서버에 고정 | 4 |
| T14 | 무료 요금제 한도 소진(과도한 호출) | ① | 공개 API 캐싱, 호출 횟수 제한 | 2~ |
| T15 | 공공데이터포털 인증키 유출 | ④ | 비밀값 `ALIO_SERVICE_KEY`에만 보관, 스크립트가 오류·로그에서 키를 가림, 파일·커밋에 쓰지 않음 | ADR 0004 |
| T16 | 수집 데이터에 악성 문구·피싱 링크 | ②④ | 웹을 읽는 세션과 저장소 쓰기 분리, `data.test.ts`(https만·HTML 태그 금지·글자 수 상한·허용 필드만) 통과해야 배포, 화면은 React 이스케이프·`safeUrl` | ADR 0004 |
| T17 | 자동 커밋 워크플로가 코드까지 바꿈 | ④ | `alio.yml`은 `public/data/alio*.json` 외 변경이 있으면 커밋하지 않고 실패, 액션 SHA 고정, 이 작업에만 `contents: write` | ADR 0004 |

## 4. 받아들이는 위험

- 사용자가 1명이라 관리자 화면·역할 체계는 두지 않는다. 허용 목록 ID 하나만 쓴다
- Vercel·Neon·GitHub 자체의 사고는 범위 밖이다. 대신 백업(PITR)과 비밀값 교체 절차를 문서로 둔다
- Claude 수집 작업이 웹페이지 속 문구를 지시로 오인할 가능성은 이 저장소에서 막을 수 없다. 서버 검증(T6)으로 결과만 걸러낸다

## 5. 확인 방법

- 단계 3부터: 권한 테스트(비로그인·다른 ID로 지원 기록 요청 시 401/404)
- CI: `npm audit signatures`, OSV 스캔, CodeQL, 의존성 고정 확인
- 배포 후: 보안 헤더 점검(`curl -I`), 수집 API에 잘못된 데이터를 보내 거부되는지 확인
