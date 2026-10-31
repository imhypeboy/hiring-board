import type { Theme } from '../types';
import { DAY_START, NIGHT_START } from '../lib/theme';
import { MoonIcon, SunIcon } from './Icons';

interface Props {
  /** 마운트 전(서버 렌더 포함)에는 null. 서버는 보는 사람의 시각을 모르기 때문이에요 */
  theme: Theme | null;
  /** 시간대 자동이 아니라 직접 고른 상태 */
  manual: boolean;
  onToggle: () => void;
}

const AUTO_HINT = `${DAY_START}시~${NIGHT_START}시는 라이트, 그 밖엔 다크로 자동 전환돼요`;

/**
 * 라이트 ↔ 다크 토글. 직접 고른 테마는 다음 전환 시각까지 유지되고, 그 뒤엔 다시 자동이에요.
 * 아이콘은 상태가 아니라 CSS(`<html data-theme>`)로 골라요. 그래서 서버 HTML과 첫 클라이언트 렌더가 항상 같아요.
 */
export function ThemeToggle({ theme, manual, onToggle }: Props) {
  const label = theme ? `${theme === 'dark' ? '라이트' : '다크'} 모드로 바꾸기` : '테마 바꾸기';
  const hint = manual
    ? `직접 고른 테마예요. ${theme === 'dark' ? `${DAY_START}시` : `${NIGHT_START}시`}부터 다시 자동으로 바뀌어요`
    : AUTO_HINT;
  return (
    <button className="hbtn" type="button" onClick={onToggle} aria-label={label} title={hint}>
      <span className="ico-sun" aria-hidden="true">
        <SunIcon />
      </span>
      <span className="ico-moon" aria-hidden="true">
        <MoonIcon />
      </span>
      {manual && <span className="dot" aria-hidden="true" />}
    </button>
  );
}
