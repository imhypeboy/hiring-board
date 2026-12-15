import {FILTER_VALUES, MAX_QUERY, MAX_REQUEST_BYTES, type FilterField, type FilterValue, type Filters} from '../../../lib/evidence-search/model';
import {search} from '../../../lib/evidence-search/search';

const NO_STORE = {'Cache-Control': 'no-store'};
const json = (data: unknown, status = 200) => Response.json(data, {status, headers: NO_STORE});
const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export async function POST(request: Request): Promise<Response> {
  if (request.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() !== 'application/json') {
    return json({error: 'JSON으로 보내 주세요.'}, 415);
  }
  if (Number(request.headers.get('content-length')) > MAX_REQUEST_BYTES) {
    return json({error: '검색 요청이 너무 길어요.'}, 413);
  }
  const reader = request.body?.getReader();
  if (!reader) return json({error: '검색 요청을 확인해 주세요.'}, 400);
  let input: unknown;
  try {
    const decoder = new TextDecoder('utf-8', {fatal: true});
    let length = 0;
    let text = '';
    for (;;) {
      const {done, value} = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > MAX_REQUEST_BYTES) {
        void reader.cancel().catch(() => {});
        return json({error: '검색 요청이 너무 길어요.'}, 413);
      }
      text += decoder.decode(value, {stream: true});
    }
    input = JSON.parse(text + decoder.decode());
  } catch {
    return json({error: '검색 요청을 확인해 주세요.'}, 400);
  } finally {
    reader.releaseLock();
  }
  if (!object(input) || Object.keys(input).some(key => key !== 'query' && key !== 'filters')) {
    return json({error: '검색 요청을 확인해 주세요.'}, 400);
  }
  const query = input.query === undefined ? '' : input.query;
  const raw = input.filters === undefined ? {} : input.filters;
  if (typeof query !== 'string' || query.length > MAX_QUERY || !object(raw) ||
      (!query.trim() && Object.keys(raw).length === 0)) {
    return json({error: '검색어 또는 검색 조건을 확인해 주세요.'}, 400);
  }
  const filters: Filters = {};
  for (const [key, value] of Object.entries(raw)) {
    const field = key as FilterField;
    if (!Object.prototype.hasOwnProperty.call(FILTER_VALUES, field) || !(FILTER_VALUES[field] as readonly unknown[]).includes(value)) {
      return json({error: '검색 조건을 확인해 주세요.'}, 400);
    }
    filters[field] = value as FilterValue;
  }
  return json(search(query, filters));
}
