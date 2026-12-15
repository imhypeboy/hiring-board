import {describe, expect, it} from 'vitest';
import type {Posting} from '../types';
import {confirmedDeadline, EMPTY_CRITERIA, filterBoardCriteria, hasCriteria, parseBoardCriteria} from './board-criteria';

const now = new Date('2026-12-15T22:04:00+09:00');
const make = (id: string, override: Partial<Posting> = {}): Posting => ({
  id, title: '사내 서비스 백엔드 엔지니어 (채용연계형 인턴)', company: '회사',
  kind: '채용연계형 인턴', career: '신입', fit: '보통', deadline: '2026-12-16T23:59:00+09:00',
  url: 'https://example.com/job/' + id, source: '회사 공고', sample: false, isNew: false, ...override,
});

describe('real board metadata criteria', () => {
  it('uses exact career and employment fields and title terms together', () => {
    const query = parseBoardCriteria('신입 백엔드 전환형 인턴');
    expect(query).toEqual({career: '신입', kind: '채용연계형 인턴', deadline: '', terms: ['백엔드'], pending: []});
    expect(filterBoardCriteria([
      make('positive'), make('wrong-kind', {kind: '인턴'}),
      make('wrong-title', {title: '프론트엔드 엔지니어'}),
      make('wrong-career', {career: '경력무관'}),
    ], query, now).map(item => item.id)).toEqual(['positive']);
  });

  it('does not use a mixed listing career as proof a specific role can take new grads', () => {
    const mixed = make('mixed', {title: 'AI코딩·프론트엔드 신입 / 백엔드·풀스택 경력 개발자', career: '신입·경력'});
    expect(filterBoardCriteria([mixed], parseBoardCriteria('신입 백엔드'), now)).toEqual([]);
  });

  it('requires all title terms and never guesses from company name', () => {
    const a = make('react-only', {title: 'React 엔지니어', company: 'NestJS'});
    const b = make('both', {title: '리액트 NestJS 풀스택'});
    expect(filterBoardCriteria([a, b], parseBoardCriteria('React NestJS'), now).map(item => item.id)).toEqual(['both']);
  });

  it.each([
    ['서울에서 신입 백엔드', '근무지·근무 방식'],
    ['React가 필수인 곳', '기술 필수·실제 업무'],
    ['연봉 3900 신입 백엔드', '연봉·급여'],
    ['React 또는 TypeScript', '제외·선택 조건'],
    ['신입 정규직 인턴', '복수 고용 형태'],
    ['오늘 밤 9시에도 접수 중', '접수 상태·세부 시각'],
    ['오늘 마감된 공고', '접수 상태·세부 시각'],
  ])('does not silently drop a condition: %s', (input, pending) => {
    const rule = parseBoardCriteria(input);
    expect(rule.pending).toContain(pending);
    expect(filterBoardCriteria([make('example')], rule, now)).toEqual([]);
  });

  it('keeps current KST and exclusive cutoff separate from missing timestamps', () => {
    const rows = [
      make('missing', {deadline:null}),
      make('date-only', {deadline:'2026-12-16'}),
      make('at', {deadline:'2026-12-15T22:04:00+09:00'}),
      make('before', {deadline:'2026-12-15T22:03:59+09:00'}),
      make('after', {deadline:'2026-12-15T22:04:01+09:00'}),
      make('tomorrow-kst', {deadline:'2026-12-15T15:00:00Z'}),
    ];
    expect(filterBoardCriteria(rows, parseBoardCriteria('마감 전'), now).map(item => item.id)).toEqual(['after','tomorrow-kst']);
    expect(filterBoardCriteria(rows, parseBoardCriteria('오늘 마감'), now).map(item => item.id)).toEqual(['after']);
    expect(filterBoardCriteria(rows, parseBoardCriteria('내일 마감'), now).map(item => item.id)).toEqual(['tomorrow-kst']);
    expect(confirmedDeadline('2026-02-30T12:00:00+09:00')).toBeNull();
  });

  it('rejects sample rows in the real flow independently of the shared loader', () => {
    expect(hasCriteria(EMPTY_CRITERIA)).toBe(false);
    expect(filterBoardCriteria([make('sample', {sample:true}), make('valid')], parseBoardCriteria('백엔드'), now).map(item => item.id)).toEqual(['valid']);
  });
});
