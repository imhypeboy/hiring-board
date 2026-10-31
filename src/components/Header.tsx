import type { RefObject } from 'react';
import type { LoadState } from '../hooks/useBoardData';
import type { Theme } from '../types';
import { BellIcon } from './Icons';
import { ThemeToggle } from './ThemeToggle';

interface Props {
  state: LoadState;
  unread: number;
  onBell: () => void;
  bellRef: RefObject<HTMLButtonElement>;
  theme: Theme;
  manualTheme: boolean;
  onToggleTheme: () => void;
}

const SYNC: Record<LoadState, { cls: string; txt: string }> = {
  loading: { cls: '', txt: '연결 중' },
  ready: { cls: '', txt: '스냅샷 · 읽기 전용' },
  error: { cls: 'off', txt: '데이터를 불러오지 못했어요' },
};

export function Header({ state, unread, onBell, bellRef, theme, manualTheme, onToggleTheme }: Props) {
  const sync = SYNC[state];
  return (
    <header className="top">
      <div className="brand">
        <span className="eyebrow">2026 하반기 신입 공채</span>
        <h1>공채 보드</h1>
      </div>
      <div className="top-right">
        {/* 정상일 때는 공고 피드에 "기준 스냅샷"이 이미 나와서, 문제가 있을 때만 보여줘요 */}
        {state === 'error' && (
          <span className={`pill ${sync.cls}`}>
            <i />
            <span>{sync.txt}</span>
          </span>
        )}
        <ThemeToggle theme={theme} manual={manualTheme} onToggle={onToggleTheme} />
        <button
          ref={bellRef}
          className="bell"
          type="button"
          onClick={onBell}
          aria-label={unread ? `알림 ${unread}건 읽지 않음` : '알림 열기'}
        >
          <BellIcon />
          {unread > 0 && <b className="num">{unread > 99 ? '99+' : unread}</b>}
        </button>
      </div>
    </header>
  );
}
