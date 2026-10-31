# 하반기 공채 보드

신입 공채 시즌에 흩어진 채용공고를 한 화면에서 마감 순으로 추적하는 개인용 대시보드입니다.
매일 아침 채용 사이트(잡코리아·캐치·사람인 등)에서 관심 직군 공고를 모아, **3일 안에 마감되는 공고**와 **나에게 맞는 공고**를 먼저 보여줍니다.

**▶ 데모: https://imhypeboy.github.io/hiring-board/**

| 데스크톱 | 모바일 (다크 모드) |
|---|---|
| ![desktop](docs/desktop.png) | ![mobile](docs/mobile-dark.png) |

## 주요 기능

- **14일 마감 레일**: 앞으로 2주간 날짜별 마감 건수를 막대로 보여주고, 3일 이내 마감은 강조색으로 표시
- **다가오는 일정**: D-DAY / D-n 배지와 함께 임박한 공고를 빠른 순으로 정리
- **공고 피드**: 회사명·직무 검색, 적합도·신입·인턴 필터, 마감 빠른 순 정렬, 원문 링크
- **알림 센터**: 마감 임박·신규 공고를 모아 보여주고 읽음 상태를 브라우저에 저장
- **적합도 분류**: 프론트엔드·인프라·보안·클라우드 등 관심 직군 기준으로 높음/보통/낮음 태깅
- **시간대 테마**: 낮(07~19시)에는 라이트, 저녁에는 다크로 자동 전환. 상단 토글로 바로 바꿀 수 있고, 직접 고른 테마는 다음 전환 시각까지 유지

## 기술 스택

- **React 18 + TypeScript** (strict), **Vite** 빌드
- **Vitest** 단위 테스트 — 날짜(KST)·D-day·필터·정렬·알림·테마 규칙·데이터 무결성
- **GitHub Actions** → GitHub Pages 자동 배포 (테스트 통과 시)

## 구현 포인트

- 화면 계산을 `src/lib`의 **순수 함수**로 분리하고 현재 시각(`now`)을 인자로 받아, 시간대와 무관하게 테스트
- 모든 마감 날짜 계산을 **KST(UTC+9) 기준**으로 처리해 접속 지역과 무관하게 D-day가 일치
- CSS 커스텀 프로퍼티 기반 **라이트/다크 테마**. 첫 화면 깜빡임 없이 시간대 테마 적용
- **반응형**: 모바일 1열 → 데스크톱(1024px~) 2열, 바텀시트
- **접근성**: 시맨틱 마크업, `aria-*` 라벨, 모달 포커스 트랩·ESC 닫기·포커스 복귀, `prefers-reduced-motion` 대응
- React 자동 이스케이프 + 링크는 `http(s)`만 허용해 XSS 방지
- 데이터 파일이 규칙(80건 이하, ID 중복 없음, `+09:00`, `https://`, 한글 깨짐 없음)을 지키는지 테스트로 검사

설계 결정은 [docs/decisions](docs/decisions/)에 정리했습니다.

## 프로젝트 구조

```
src/
├── components/   # Header, ThemeToggle, SeasonPanel, AgendaList, PostFeed, NotificationSheet, Sheet, Toast
├── hooks/        # useBoardData, useTheme, useNow, useReadSet
├── lib/          # 순수 함수 (date, posts, agenda, rail, notifs, theme, demo) + *.test.ts
├── types/        # Posting, Radar, Application, AppEvent, Stage
└── styles/       # 전역 CSS (테마 변수)
public/data/      # 공고 스냅샷 JSON
```

## 데이터

- `public/data/postings.json` — 공고 스냅샷 (2026-10-31 수집, 80건)
- `public/data/radar.json` — 수집 시각과 출처

원본은 실시간 DB와 연동된 버전이고, 이 저장소는 **읽기 전용 데모**입니다. 개인 지원 기록은 포함하지 않았습니다.
데모는 언제 열어도 수집 당일처럼 보이도록 마감일을 오늘 기준으로 옮겨 보여줍니다. 원래 날짜는 `?raw`를 붙여 확인할 수 있습니다.

## 로컬 실행

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # 단위 테스트
npm run build      # dist/ 에 정적 파일 생성
```
