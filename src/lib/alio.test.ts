// 알리오 변환·거르기 테스트. 아래 항목은 테스트용으로 만든 가짜 데이터예요 (실제 공고 아님).
import { describe, expect, it } from 'vitest';
import {
  alioCareer,
  alioFit,
  alioUrl,
  assertComplete,
  isTransient,
  parseAlioList,
  selectAlio,
  ymdToDeadline,
  type AlioItem,
} from './alio';

const item = (over: Partial<AlioItem>): AlioItem => ({
  recrutPblntSn: 1001,
  instNm: '테스트공단',
  recrutPbancTtl: '2026년 신입 정규직 채용',
  recrutSeNm: '신입',
  hireTypeNmLst: '정규직',
  workRgnNmLst: '서울특별시',
  ncsCdNmLst: '정보통신',
  acbgCondNmLst: '대졸(4년)',
  pbancEndYmd: '20261115',
  srcUrl: 'https://example.org/recruit/1001',
  replmprYn: 'N',
  ...over,
});

describe('parseAlioList', () => {
  it('정상 응답, item으로 감싼 형태도 받음', () => {
    const r = parseAlioList({ resultCode: 200, totalCount: 2, result: [item({}), { item: item({ recrutPblntSn: 2 }) }] });
    expect(r.totalCount).toBe(2);
    expect(r.items.map((x) => x.recrutPblntSn)).toEqual([1001, 2]);
  });
  it('게이트웨이 오류(키 미등록 등)와 API 오류는 예외', () => {
    expect(() => parseAlioList({ OpenAPI_ServiceResponse: { cmmMsgHeader: { returnAuthMsg: 'SERVICE_KEY_IS_NOT_REGISTERED_ERROR' } } })).toThrow(/SERVICE_KEY/);
    expect(() => parseAlioList({ resultCode: 500, resultMsg: 'fail' })).toThrow(/500/);
  });
});

describe('수집 완결성', () => {
  it('전체 건수만큼 서로 다른 공고를 받으면 통과, 정상 0건도 통과', () => {
    expect(() => assertComplete([item({}), item({ recrutPblntSn: 2 })], 2)).not.toThrow();
    expect(() => assertComplete([], 0)).not.toThrow();
  });
  it('덜 받았거나(상한·빈 페이지) 같은 공고가 겹치면 실패', () => {
    expect(() => assertComplete([item({})], 2)).toThrow(/1 unique of 2/);
    expect(() => assertComplete([item({}), item({})], 2)).toThrow(/1 unique of 2/);
  });
  it('전체 건수를 모르면 실패', () => {
    expect(() => assertComplete([], Infinity)).toThrow(/invalid/);
    expect(() => assertComplete([], NaN)).toThrow(/invalid/);
  });
  it('다시 시도할 상태: 429·5xx만', () => {
    expect([429, 500, 503].map(isTransient)).toEqual([true, true, true]);
    expect([200, 400, 401, 403, 404].map(isTransient)).toEqual([false, false, false, false, false]);
  });
});

describe('변환 규칙', () => {
  it('마감일 형식 두 가지, 모르면 null', () => {
    expect(ymdToDeadline('20261115')).toBe('2026-11-15T23:59:00+09:00');
    expect(ymdToDeadline('2026-11-15')).toBe('2026-11-15T23:59:00+09:00');
    expect(ymdToDeadline('상시')).toBeNull();
  });
  it('적합도: 정보통신 높음, 경영·회계·사무 보통, 나머지 제외', () => {
    expect(alioFit('기계,정보통신')).toBe('높음');
    expect(alioFit('경영.회계.사무')).toBe('보통');
    expect(alioFit('경영·회계·사무')).toBe('보통');
    expect(alioFit('보건.의료')).toBeNull();
  });
  it('채용구분: 신입, 신입+경력만', () => {
    expect(alioCareer('신입')).toBe('신입');
    expect(alioCareer('신입+경력')).toBe('신입·경력');
    expect(alioCareer('경력')).toBeNull();
    expect(alioCareer('외국인 전형')).toBeNull();
  });
  it('원문 주소는 https만, 아니면 잡알리오 상세로', () => {
    expect(alioUrl(item({}))).toBe('https://example.org/recruit/1001');
    expect(alioUrl(item({ srcUrl: 'http://insecure.example' }))).toBe('https://job.alio.go.kr/recruitview.do?idx=1001');
    expect(alioUrl(item({ srcUrl: 'javascript:alert(1)' }))).toBe('https://job.alio.go.kr/recruitview.do?idx=1001');
  });
});

describe('selectAlio', () => {
  it('조건에 맞는 공고만, 보드 형식으로', () => {
    const items = [
      item({}),
      item({ recrutPblntSn: 2, workRgnNmLst: '부산광역시' }),
      item({ recrutPblntSn: 3, hireTypeNmLst: '무기계약직' }),
      item({ recrutPblntSn: 4, recrutSeNm: '경력' }),
      item({ recrutPblntSn: 5, replmprYn: 'Y' }),
      item({ recrutPblntSn: 6, acbgCondNmLst: '고졸' }),
      item({ recrutPblntSn: 7, ncsCdNmLst: '보건.의료' }),
      item({ recrutPblntSn: 8, ncsCdNmLst: '경영.회계.사무', workRgnNmLst: '서울특별시,경기도', pbancEndYmd: '20261110' }),
      item({ recrutPblntSn: 'x9' }),
    ];
    const r = selectAlio(items, new Set(['alio-1001']));
    expect(r.map((p) => p.id)).toEqual(['alio-8', 'alio-1001']); // 마감 빠른 순
    expect(r[1]).toEqual({
      id: 'alio-1001',
      company: '테스트공단',
      title: '2026년 신입 정규직 채용',
      kind: '정규직',
      career: '신입',
      fit: '높음',
      deadline: '2026-11-15T23:59:00+09:00',
      url: 'https://example.org/recruit/1001',
      source: '알리오',
      isNew: false,
      sample: false,
    });
    expect(r[0]?.isNew).toBe(true);
  });
  it('제목의 HTML 태그·공백 정리, 같은 공고는 하나만', () => {
    const r = selectAlio([item({ recrutPbancTtl: '  <b>신입</b>\n 채용 ' }), item({})], new Set());
    expect(r).toHaveLength(1);
    expect(r[0]?.title).toBe('2026년 신입 정규직 채용');
    expect(selectAlio([item({ recrutPbancTtl: '<b>신입</b>\n 채용' })], new Set())[0]?.title).toBe('신입 채용');
  });
  it('겹쳐 쓴 태그도 꺾쇠가 남지 않음 (CodeQL js/incomplete-multi-character-sanitization)', () => {
    const r = selectAlio([item({ recrutPbancTtl: '<scr<script>ipt>alert(1)</script> 채용' })], new Set());
    expect(r[0]?.title).not.toMatch(/[<>]/);
  });
  it('기간제·계약직·일용직 제외, 정규직이 함께 적힌 공고는 유지', () => {
    const titles = [
      'OO공사 서울지역본부 기간제근로자(매입행정역) 채용공고',
      '2026년도 제1차 장애인식개선팀 기간제 계약직 채용 공고',
      '기획조정실 비정규직(기간제) 채용공고',
      '강북지사 OA설비 유지보수 일용근로자 모집공고',
      '2027년 제1차 직원 채용 공고(정규직, 계약직)',
      '2026년도 제5차 채용(정규직, 체험형 청년인턴)',
      '2026년 하반기 신입직원 채용 공고',
    ];
    const r = selectAlio(
      titles.map((t, i) => item({ recrutPblntSn: i + 1, recrutPbancTtl: t })),
      new Set(),
    );
    expect(r.map((p) => p.id)).toEqual(['alio-5', 'alio-6', 'alio-7']);
  });
  it('고용형태는 항목 단위로: 비정규직만이면 제외', () => {
    expect(selectAlio([item({ hireTypeNmLst: '비정규직' })], new Set())).toHaveLength(0);
    expect(selectAlio([item({ hireTypeNmLst: '정규직,비정규직' })], new Set())).toHaveLength(1);
  });
  it('수도권 옵션', () => {
    const r = selectAlio([item({ workRgnNmLst: '경기도' })], new Set(), { regions: ['서울', '경기', '인천'] });
    expect(r).toHaveLength(1);
  });
});
