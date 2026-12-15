import {useState, type FormEvent} from 'react';
import {CAREERS, DEADLINES, EMPTY_CRITERIA, hasCriteria, KINDS, parseBoardCriteria, type BoardCriteria as Criteria} from '../lib/board-criteria';

export function BoardCriteria({value, onChange, opened, onToggle}: {
  value: Criteria;
  onChange: (value: Criteria) => void;
  opened: boolean;
  onToggle: () => void;
}) {
  const [draft, setDraft] = useState('');
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draft.trim()) onChange(parseBoardCriteria(draft));
  }
  const clear = () => { setDraft(''); onChange(EMPTY_CRITERIA); };
  return (
    <section className="criteria" id="board-conditions" aria-label="보드 조건 검색">
      <button type="button" className="btn secondary small" onClick={() => { if (opened) setDraft(''); onToggle(); }}
        aria-controls="board-criteria-panel" aria-expanded={opened}>조건 검색</button>
      {opened && <div className="criteria-panel" id="board-criteria-panel">
        <p>보드의 공고 제목과 분류를 검색해요. 근무지·연봉·필수 기술·현재 접수 여부는 원문에서 확인해 주세요.</p>
        <form className="criteria-form" onSubmit={submit}>
          <label htmlFor="criteria-query">찾고 싶은 공고</label>
          <div className="criteria-input-row">
            <input id="criteria-query" value={draft} onChange={event => setDraft(event.target.value)}
              type="search" placeholder="예: 신입 백엔드 전환형 인턴" autoComplete="off" maxLength={160} />
            <button type="submit" className="btn ai" disabled={!draft.trim()}>조건 적용</button>
          </div>
        </form>
        <div className="criteria-selects">
          <label>공고 경력 분류
            <select value={value.career} onChange={event => onChange({...value, career: event.target.value as Criteria['career']})}>
              <option value="">전체</option>{CAREERS.map(career => <option key={career}>{career}</option>)}
            </select>
          </label>
          <label>공고 고용 형태
            <select value={value.kind} onChange={event => onChange({...value, kind: event.target.value as Criteria['kind']})}>
              <option value="">전체</option>{KINDS.map(kind => <option key={kind}>{kind}</option>)}
            </select>
          </label>
          <label>보드에 기록된 마감
            <select value={value.deadline} onChange={event => onChange({...value, deadline: event.target.value as Criteria['deadline']})}>
              <option value="">전체</option>{DEADLINES.map(({value, label}) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
        </div>
        {value.terms.length > 0 && <div className="criteria-chips" role="group" aria-label="제목 키워드">
          <span>제목에 모두 포함</span>{value.terms.map(term => <button type="button" className="btn secondary small" key={term}
            aria-label={term + ' 키워드 제거'} onClick={() => onChange({...value, terms: value.terms.filter(item => item !== term)})}>{term} ×</button>)}
        </div>}
        {value.pending.length > 0 && <div className="criteria-pending">
          <p>보드 데이터로 확인할 수 없거나 해석이 모호한 조건이 있어요. 결과를 보려면 문장에서 해당 조건을 빼고 다시 적용해 주세요.</p>
          <div className="criteria-chips" role="group" aria-label="확인할 수 없는 조건">
            {value.pending.map(item => <span className="badge b-far" key={item}>{item}</span>)}
          </div>
        </div>}
        {hasCriteria(value) && <button type="button" className="btn secondary small" onClick={clear}>조건 검색 초기화</button>}
      </div>}
    </section>
  );
}
