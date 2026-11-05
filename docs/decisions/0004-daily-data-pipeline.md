# 0004. 매일 아침 데이터 파이프라인: 민간 수집 + 공공기관(알리오) API → Vercel

- 상태: 채택 (2026-11-01). 1~3단계 진행 중
- 관련: [ADR 0003](0003-backend-nextjs-postgres.md), [위협 모델](../security/threat-model.md)

## 배경 (2026-11-01 확인)

| 구성 | 상태 |
|---|---|
| Claude 예약 작업 `trig_01FoTPy…` (채용공고 수집) | 매일 실행 중. **결과를 Claude 아티팩트 DB에만 씀** |
| Claude 예약 작업 `trig_01TPDv…` (Gmail → 지원 기록) | 매일 07:52. 아티팩트 DB의 `apps`(개인 데이터)에만 씀 |
| Vercel 사이트 | 저장소의 `public/data/postings.json`(2026-10-31 스냅샷)을 읽음 → **갱신 안 됨** |

하루 만에 새 공고 14건, 빠진 공고 14건, 바뀐 공고 7건이 사이트에 반영되지 않았다. 또 DB의 `manual-*` 공고 5건은 `url`이 없고 불필요한 `id` 필드가 있어 저장소 데이터 규칙과 맞지 않았다.

요청: (1) 공공기관 채용정보(job.alio.go.kr)도 매일 08:00 갱신 (2) 민간 수집도 08:00으로.

## 결정

### 원칙

1. **웹을 읽는 작업과 저장소 쓰기 권한을 분리한다.** 웹페이지를 읽는 Claude 세션은 프롬프트 주입에 노출된다. 그 세션에는 GitHub 쓰기 권한을 주지 않는다.
2. **API가 있으면 LLM 대신 코드로 수집한다.** 공공기관은 공식 API가 있으므로 결정적인 스크립트(GitHub Actions)로 가져온다. 결과가 매번 같고, 비밀값은 GitHub에만 둔다.
3. **들어오는 데이터는 모두 같은 검사를 통과해야 배포된다.** (`src/lib/data.test.ts`, 스키마·글자 수·https·깨진 문자)
4. **개인 데이터(`apps`)는 이 경로에 절대 태우지 않는다.**

### 구조

```
07:00  [Claude 예약 작업] 민간 사이트 수집 ──→ Claude 아티팩트 DB (postings, meta/radar)
06:23  [GitHub Actions alio.yml] 공식 API ──→ 검사 ──→ public/data/alio.json 커밋 ──→ Vercel 배포
07:50  [Claude 예약 작업: 내보내기] DB 읽기만 ──→ 변환·검사 ──→ public/data/postings.json PR
       (웹을 읽지 않음, apps를 읽지 않음)        └─ CI 통과 + 데이터 파일만 바뀐 PR → 병합 → Vercel 배포
```

### 공공기관 (알리오)

- API: 공공데이터포털 「재정경제부_공공기관 채용정보 조회서비스」(data.go.kr/data/15125273), `GET https://apis.data.go.kr/1051000/recruitment/list`, JSON. 무료, 이용허락범위 제한 없음. 개발계정 자동승인·일 1,000건
- 조회: `ongoingYn=Y`(진행 중), `numOfRows=100`으로 전체 페이지. 하루 수십 회 호출이라 한도 안
- 필터는 **코드값이 아니라 응답의 이름 필드로** 한다. 코드표가 공개 문서에 없어 추측한 코드로 거르면 공고를 놓칠 수 있기 때문이다
  - 근무지 `workRgnNmLst`에 서울(수도권 옵션: 경기·인천)
  - 고용형태 `hireTypeNmLst`에 정규직
  - 채용구분 `recrutSeNm`이 신입 또는 신입+경력
  - 학력 `acbgCondNmLst`가 있으면 대졸(4년) 또는 학력무관 포함
- 적합도: 직무 `ncsCdNmLst`에 정보통신 → 높음, 경영·회계·사무 → 보통, 그 밖 → 제외
- 형식: `id`는 `alio-<recrutPblntSn>`, `source` "알리오", 마감은 `pbancEndYmd` 23:59 KST, 원문은 `srcUrl`(https) 또는 `https://job.alio.go.kr/recruitview.do?idx=<sn>`
- 인증키는 GitHub Actions 비밀값 `ALIO_SERVICE_KEY`에만. 로그·커밋·화면에 남기지 않는다
- 워크플로는 검사(`npm test`)를 통과한 경우에만, `public/data/alio*.json`만 바뀌었는지 확인한 뒤 `main`에 직접 커밋한다. (GITHUB_TOKEN으로 만든 PR은 CI를 다시 트리거하지 않아 자동 병합이 멈추기 때문에, 같은 작업 안에서 검사를 끝내고 커밋한다)

### 민간 수집 (기존 Claude 예약 작업)

- 실행 시각만 09:48 → **08:00**으로 변경 (2026-11-01 완료). 프롬프트는 그대로
- 내보내기는 별도 예약 작업이 DB를 **읽기만** 해서 저장소 형식으로 바꾼다 (`scripts/import-artifact-export.mjs`)
  - `sample: true` 제외, `id`·`version` 같은 DB 메타 필드 제거, `url`이 없으면 `null`(화면에서 "원문 링크 없음")
  - 결과는 PR로만 올리고, CI 통과 + `public/data/`만 바뀐 PR이어야 병합

### 화면

- `postings.json`(민간)과 `alio.json`(공공)을 함께 읽어 합친다. `alio.json`이 없거나 실패해도 민간 공고는 보인다
- 필터 칩에 "공공기관" 추가. 출처는 카드 메타에 "알리오"로 표시
- 매일 갱신되면 "날짜 재생"의 이동 일수가 0이 되어 자연히 꺼진다

## 단계

| 단계 | 내용 | 누가 | 상태 |
|---|---|---|---|
| 0 | 민간 수집 08:00으로 변경 | Claude | ✅ |
| 1 | 오늘 DB로 수동 동기화 PR, `url: null` 허용·검사 강화, 변환 스크립트 | Claude | 진행 |
| 2 | 알리오 수집 스크립트·테스트·`alio.yml`·화면 합치기 | Claude | 진행 |
| 3 | 공공데이터포털 가입·활용신청 → 인증키를 `gh secret set ALIO_SERVICE_KEY`로 등록 | **저장소 주인** | 대기 |
| 4a | 데이터 전용 PR 자동 병합 `data-automerge.yml`: CI 성공 + `data/` 브랜치 + 주인이 연 PR + `postings.json`·`radar.json`만 변경 + CI가 검사한 커밋 그대로일 때만 | Claude | 진행 |
| 4b | 내보내기 예약 작업(08:40) 생성: DB 읽기만 → 변환·검사 → `data/…` 브랜치 PR | 저장소 주인 승인 후 Claude | 대기 |
| 5 | ADR 0003 2단계(DB)에서 `public/data/*.json` 대신 Postgres로 적재 (병합 시 Actions가 upsert) | Claude | 이후 |

## 대안

- **job.alio.go.kr 화면이 쓰는 내부 JSON을 키 없이 호출**: 당장은 편하지만 공개된 계약이 아니라 언제든 바뀌거나 막힐 수 있다. 공식 API를 쓴다.
- **수집 작업이 직접 GitHub에 커밋**: 웹을 읽는 세션에 저장소 쓰기 권한이 생겨 원칙 1에 어긋난다.
- **Claude 예약 작업이 알리오도 수집**: API가 있는데 LLM으로 가져오면 결과가 흔들리고 비용이 든다.


## 2026-11-06 시각 조정
- 알리오 수집 예약 08:00 → 06:23 KST. UTC 정각 예약이 실제로는 11:56~12:51에 실행돼 4시간 가까이 늦었음. GitHub 예약은 정시 실행을 보장하지 않으므로 붐비는 정각을 피함.
- 현재 시각: 민간 수집 07:00, 공공기관 06:23(지연 가능), 내보내기 07:50.
