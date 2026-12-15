import {describe, expect, it} from 'vitest';
import {POST} from '../../app/api/evidence-search/route';
import benchmark from './fixtures/benchmark.json';
import fixture from './fixtures/postings.json';
import {EXAMPLES, MAX_REQUEST_BYTES} from './model';
import {availability, checkFixture, getSource, kstMillis, search, SNAPSHOT} from './search';

describe('fictional evidence search', () => {
  it('keeps the 10 fixtures and five labeled benchmark questions separate from production data', () => {
    expect(SNAPSHOT.count).toBe(10);
    expect(benchmark.map(item => item.query)).toEqual(EXAMPLES);
    expect(getSource('real-01')).toBeUndefined();
  });

  it.each(benchmark)('matches guarded Python prototype case $id and exact source quotes', ({query, expected, evidence_fields, hard_negatives}) => {
    const result = search(query);
    expect(result.dataset).toBe('fictional');
    expect(result.status).toBe(expected.length ? 'matched' : 'not_verified');
    const ids = result.results.map(card => card.id);
    expect([...ids].sort()).toEqual([...expected].sort());
    for (const id of Object.keys(hard_negatives)) expect(ids).not.toContain(id);
    for (const {id, evidence, sourceUrl} of result.results) {
      expect(sourceUrl).toBe('/evidence-search/sources/' + id);
      expect(evidence.map(entry => entry.field)).toEqual(expect.arrayContaining(evidence_fields));
      for (const entry of evidence) {
        expect(entry.quote).not.toBe('');
        expect(getSource(id)?.sections[entry.section]).toContain(entry.quote);
      }
    }
  });

  it('rejects impossible, date-only or unqualified timestamps', () => {
    for (const timestamp of ['2026-02-30T21:00:00+09:00', '2026-12-15', '2026-12-15T21:00:00',
      '2026-12-15T21:00:00Z', '2026-12-15T24:00:00+09:00']) {
      expect(kstMillis(timestamp)).toBeNull();
    }
  });

  it('uses an exclusive deadline and fails closed for missing/closed data', () => {
    const cutoff = kstMillis('2026-12-15T21:00:00+09:00')!;
    const exact = getSource('demo-03')!;
    expect(availability(exact, cutoff - 1)).toBe('open');
    expect(availability(exact, cutoff)).toBe('expired');
    expect(availability(getSource('demo-04')!, cutoff)).toBe('closed');
    expect(availability(getSource('demo-05')!, cutoff)).toBe('unknown_deadline');
    expect(availability(getSource('demo-07')!, cutoff)).toBe('unknown_state');
  });

  it('does not treat title, preferred skills or internal tools as evidence of required/customer work', () => {
    expect(search('React가 필수인 곳은?').results.map(item => item.id).sort()).toEqual(['demo-01', 'demo-06']);
    expect(search('React로 고객 화면을 만드는 곳은?').results.map(item => item.id).sort()).toEqual(['demo-01', 'demo-03']);
    const vue = search('Vue').results;
    expect(vue.length).toBeGreaterThan(0);
    expect(vue.every(item => item.evidence.some(entry => entry.field === 'keyword' && entry.quote.includes('Vue')))).toBe(true);
  });

  it('abstains instead of ignoring extra and conflicting constraints', () => {
    for (const query of ['서울 신입 React가 필수인 곳은? 대기업', 'Vue가 필수인 곳은?',
      'React 말고 Vue', '강남구 성동구의 신입 전환형 인턴은?', '오늘 밤 25시에도 지원 가능한 곳은?',
      '오늘 오후 7시에 지원 가능한 곳은?', 'React와 TypeScript가 필수인 곳은?']) {
      expect(search(query)).toMatchObject({status: 'unsupported', results: []});
    }
    expect(search('강남구의 신입 전환형 인턴은?', {location: '성동구'})).toMatchObject({status: 'unsupported', results: []});
  });

  it('rejects bad evidence at fixture load', () => {
    const wrong = structuredClone(fixture);
    wrong.items[0]!.facts.skill_required!.quote = '원문에 없는 문장';
    expect(() => checkFixture(wrong)).toThrow(/lacks section evidence/);
    wrong.items[0]!.facts.skill_required!.section = '우대 사항';
    expect(() => checkFixture(wrong)).toThrow(/lacks section evidence/);
  });
});

function submit(body: string, type = 'application/json', length?: string) {
  const headers = new Headers({'Content-Type': type});
  if (length !== undefined) headers.set('Content-Length', length);
  return POST(new Request('http://localhost/api/evidence-search', {method: 'POST', body, headers}));
}

describe('experiment API', () => {
  it('validates explicit filters and sends same-origin fictional results with no caching', async () => {
    const response = await submit('{"filters":{"location":"강남구","career":"신입","conversion":true}}');
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    const result = await response.json();
    expect(result.dataset).toBe('fictional');
    expect(result.evaluatedAt).toBe('2026-12-15T20:00:00+09:00');
    expect(result.results.map((item: {id: string}) => item.id).sort()).toEqual(['demo-01', 'demo-02']);
  });

  it.each([
    ['{"query":', 'application/json', 400],
    ['{"query":["React"]}', 'application/json', 400],
    ['{"query":"React","evaluatedAt":"2026-12-15"}', 'application/json', 400],
    ['{"filters":{"remote_min":true}}', 'application/json', 400],
    ['{"filters":{"conversion":1}}', 'application/json', 400],
    ['{"filters":{"__proto__":true}}', 'application/json', 400],
    ['{"query":" "}', 'application/json', 400],
    ['{}', 'text/plain', 415],
  ] as const)('rejects inappropriate body %s safely', async (body, type, status) => {
    expect((await submit(body, type)).status).toBe(status);
  });

  it('enforces UTF-8 byte limits with or without a size header', async () => {
    expect((await submit('x'.repeat(MAX_REQUEST_BYTES + 1))).status).toBe(413);
    expect((await submit('{"query":"React"}', 'application/json', String(MAX_REQUEST_BYTES + 1))).status).toBe(413);
    expect((await submit(JSON.stringify({query: 'a'.repeat(161)}))).status).toBe(400);
  });
});
