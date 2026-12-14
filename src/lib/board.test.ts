import { explore, initial, parseSearch, searchHash } from "./explore";
import { dayNum } from "./date";
import { describe, expect, it } from 'vitest';
import type { Application, Posting } from '../types';
import { agendaItems, groupByDay, splitAgenda } from './agenda';
import { buildNotifs } from './notifs';
import { alreadyApplied, countHighFit, fitRank, selectPosts, summarizeFresh } from './posts';
import { buildRail, headline } from './rail';
import { safeUrl } from './safe';

const now = new Date('2026-10-31T10:00:00+09:00');

const post = (over: Partial<Posting>): Posting => ({
  id: 'x-1',
  company: '회사',
  title: '프론트엔드 개발',
  kind: '정규직',
  career: '신입',
  fit: '높음',
  deadline: null,
  url: 'https://example.com/1',
  source: '잡코리아',
  isNew: false,
  sample: false,
  ...over,
});

const posts: Posting[] = [
  post({ id: 'a', company: '알파', deadline: '2026-11-02T23:59:00+09:00', fit: '보통' }),
  post({ id: 'b', company: '베타', deadline: '2026-11-02T23:59:00+09:00', fit: '높음', kind: '채용연계형 인턴' }),
  post({ id: 'c', company: '감마', deadline: null, career: '경력' }),
  post({ id: 'd', company: '델타', deadline: '2026-10-30T23:59:00+09:00' }), // 지남
  post({ id: 'e', company: '엡실론', deadline: '2026-11-20T23:59:00+09:00', isNew: true, fit: '낮음' }),
];

describe('safeUrl', () => {
  it('http(s)만 통과', () => {
    expect(safeUrl('https://a.com/x')).toBe('https://a.com/x');
    expect(safeUrl('javascript:alert(1)')).toBeNull();
    expect(safeUrl('')).toBeNull();
    expect(safeUrl(null)).toBeNull();
  });
});

describe('공고 필터·정렬', () => {
  it('지난 공고 제외, 마감 순 → 같으면 적합도 순, 상시는 맨 뒤', () => {
    expect(selectPosts(posts, 'all', '', now).map((p) => p.id)).toEqual(['b', 'a', 'e', 'c']);
  });
  it('필터', () => {
    expect(selectPosts(posts, 'high', '', now).map((p) => p.id)).toEqual(['b', 'c']);
    expect(selectPosts(posts, 'new', '', now).map((p) => p.id)).toEqual(['b', 'a', 'e']);
    expect(selectPosts(posts, 'intern', '', now).map((p) => p.id)).toEqual(['b']);
  });
  it('검색은 회사명·제목, 대소문자 무시', () => {
    expect(selectPosts(posts, 'all', '  감마 ', now).map((p) => p.id)).toEqual(['c']);
    expect(selectPosts([post({ title: 'React Developer' })], 'all', 'react', now)).toHaveLength(1);
  });
  it('공공기관(알리오)만 보기', () => {
    const pub = post({ id: 'alio-1', source: '알리오', deadline: '2026-11-05T23:59:00+09:00' });
    expect(selectPosts([...posts, pub], 'public', '', now).map((p) => p.id)).toEqual(['alio-1']);
  });
  it('새로 들어온 공고만 보기', () => {
    expect(selectPosts(posts, 'fresh', '', now).map((p) => p.id)).toEqual(['e']);
  });
  it('새 공고 요약은 마감 지난 공고를 빼고 셈', () => {
    const extra = [post({ id: 'n1', isNew: true, fit: '보통', deadline: null }), post({ id: 'n2', isNew: true, deadline: '2026-10-30T23:59:00+09:00' })];
    expect(summarizeFresh([...posts, ...extra], now)).toEqual({ count: 2, highFit: 0 });
    expect(summarizeFresh([], now)).toEqual({ count: 0, highFit: 0 });
  });
  it('fitRank / countHighFit', () => {
    expect([fitRank('높음'), fitRank('보통'), fitRank('낮음'), fitRank(undefined)]).toEqual([0, 1, 2, 3]);
    expect(countHighFit(posts, now)).toBe(2); // b, c (d는 지남)
  });
  it('이미 지원한 회사 표시 (㈜·괄호 무시, 공고에서 추가한 건 제외)', () => {
    const apps = [{ id: '1', company: '알파 (Alpha)', role: '', status: 'writing', deadline: null }] as Application[];
    expect(alreadyApplied(post({ company: '㈜알파' }), apps)).toBe(true);
    expect(alreadyApplied(post({ id: 'p9', company: '알파' }), [{ ...apps[0]!, fromPost: 'p9' }])).toBe(false);
  });
});

describe('레일·헤드라인', () => {
  it('14일 칸에 마감 건수가 쌓이고 3일 안 건수로 헤드라인', () => {
    const days = buildRail([], posts, now);
    expect(days).toHaveLength(14);
    expect(days[2]?.post).toBe(2); // 11-02
    expect(days.reduce((s, d) => s + d.post, 0)).toBe(2); // 11-20은 14일 밖
    expect(headline(days)).toEqual({ kind: 'soon', n: 2 });
    expect(headline(buildRail([], [], now))).toEqual({ kind: 'none' });
  });
});

describe('다가오는 일정', () => {
  it('3일 안 마감 공고만 들어가요', () => {
    const items = agendaItems([], posts, now);
    expect(items.map((x) => (x.kind === 'post' ? x.post.id : ''))).toEqual(['a', 'b']);
    expect(splitAgenda(items, now).soonCount).toBe(2);
  });
  it('날짜별로 묶고 오늘·내일·모레 이름을 붙여요', () => {
    const extra = [
      post({ id: 'd0', deadline: '2026-10-31T23:59:00+09:00' }),
      post({ id: 'd1', deadline: '2026-11-01T18:00:00+09:00' }),
    ];
    const g = groupByDay(agendaItems([], [...posts, ...extra], now), now);
    expect(g.map((x) => [x.label, x.items.length])).toEqual([
      ['오늘', 1],
      ['내일', 1],
      ['모레', 2],
    ]);
  });
  it('사흘 뒤부터는 날짜로 표시해요', () => {
    const g = groupByDay(agendaItems([], [post({ deadline: '2026-11-03T12:00:00+09:00' })], now), now);
    expect(g[0]?.label).toBe('11.03 (화)');
  });
  it('AI역량검사는 강조 카드로 빠져요', () => {
    const app: Application = {
      id: 'app1', company: '회사', role: '개발', status: 'test', deadline: null,
      events: [{ id: 'e1', type: 'aitest', title: 'AI역량검사', start: null, end: '2026-11-01T18:00:00+09:00', url: null, note: '', done: false }],
    };
    const s = splitAgenda(agendaItems([app], posts, now), now);
    expect(s.feature?.app.id).toBe('app1');
    expect(s.list).toHaveLength(2);
    expect(s.soonCount).toBe(3);
  });
});

describe('알림', () => {
  it('임박 마감 → 신규 공고 순, 마감 단계가 ID에 들어가요', () => {
    const n = buildNotifs([], posts, now);
    expect(n.map((x) => x.id)).toEqual(['post:a:d3', 'post:b:d3', 'new:e']);
    expect(n[0]).toMatchObject({ tag: 'D-2', cls: 'n-orange', url: 'https://example.com/1' });
  });
  it('하루 남으면 ID가 바뀌어 다시 안 읽음이 돼요', () => {
    const later = new Date('2026-11-01T10:00:00+09:00');
    expect(buildNotifs([], posts, later)[0]).toMatchObject({ id: 'post:a:d1', cls: 'n-red' });
  });
});

describe('마감 탐색', () => {
  it('마감 시각이 되면 목록과 일정에서 동시에 빠진다', () => {
    const data = [post({deadline: now.toISOString()})];
    expect(explore(data, initial, new Set(), now)).toHaveLength(0);
    expect(buildRail([], data, now)[0]?.post).toBe(0);
  });
  it('두 번째 주에만 마감이 있어도 헤드라인에 표시한다', () => {
    const data = [post({deadline:'2026-11-07T00:00:00+09:00'})];
    expect(headline(buildRail([], data, now))).toEqual({kind:'fortnight', n:1});
  });
  it('선택한 날짜와 임박 건수가 일정과 일치한다', () => {
    const days = buildRail([], posts, now);
    expect(explore(posts, {...initial, day:dayNum(now)+2}, new Set(), now)).toHaveLength(days[2]!.post);
    expect(explore(posts, {...initial, scope:'soon'}, new Set(), now)).toHaveLength(2);
  });
  it('저장한 공고 중 마감 전인 것만 찾는다', () => {
    expect(explore(posts, {...initial, scope:'saved'}, new Set(['b','d']), now).map(p => p.id)).toEqual(['b']);
  });
  it('신규와 상세 조건을 조합한다', () => {
    const extra = post({source:'알리오', kind:'인턴', isNew:true});
    expect(explore([...posts,extra], {...initial, scope:'fresh', filters:['public','intern']}, new Set(), now)).toEqual([extra]);
  });
  it('한글 검색어와 조건을 주소에서 복원한다', () => {
    const value = {...initial, q:'서울 & IT', day:dayNum(now)};
    expect(parseSearch('#'+searchHash(value))).toEqual(value);
    expect(parseSearch('#day=NaN&filter=wrong&view=abc')).toEqual(initial);
  });
});
