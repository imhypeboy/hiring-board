import type { Theme } from '../types';
import { DAY_START, NIGHT_START } from '../lib/theme';
import { MoonIcon, SunIcon } from './Icons';

interface Props {
  theme: Theme;
  /** 시간대 자동이 아니라 직접 고른 상태 */
  manual: boolean;
  onToggle: () => void;
}

/** 라이트 ↔ 다크 토글. 직접 고른 테마는 다음 전환 시각까지 유지되고, 그 뒤엔 다시 자동이에요 */
export function ThemeToggle({ theme, manual, onToggle }: Props) {
  const next = theme === 'dark' ? '라이트' : '다크';
  const hint = manual
    ? `직접 고른 테마예요. ${theme === 'dark' ? `${DAY_START}시` : `${NIGHT_START}시`}부터 다시 자동으로 바뀌어요`
    : `${DAY_START}시~${NIGHT_START}시는 라이트, 그 밖엔 다크로 자동 전환돼요`;
  return (
    <button className="hbtn" type="button" onClick={onToggle} aria-label={`${next} 모드로 바꾸기`} title={hint}>
      {theme === 'dark' ? <MoonIcon /> : <SunIcon />}
      {manual && <span className="dot" aria-hidden="true" />}
    </button>
  );
}
