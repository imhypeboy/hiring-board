import { useEffect, useRef, useState } from 'react';
import { kp, pad } from '../lib/date';
import { CloseIcon } from './Icons';

/**
 * "새로 들어온 공고" 플로팅 카드 (docs/decisions/0002 "구조로 풀기").
 *
 * 화면의 기본 흐름(헤드라인 → 오늘 마감)은 "내가 해야 할 일"이고, 새 공고는 "제안"이에요.
 * 둘이 같은 자리에서 시선을 다투지 않도록, 제안을 본문 위에 떠 있는 카드로 분리했어요.
 * - 광고처럼 보이지 않게 그래픽·강조색 없이 문장 하나 + 버튼 하나
 * - 사용자가 스크롤을 시작하면 알약 자리(오른쪽 아래)로 줄어들며 접히고, 누르면 살짝 튀어 오르며 다시 펼쳐져요
 * - 닫으면 그날(KST)은 다시 나오지 않아요
 * 데이터는 브라우저에서 불러오므로 서버 렌더에서는 항상 아무것도 그리지 않아요 (하이드레이션 안전).
 */
const DISMISS_KEY = 'board-fresh-dismissed';
const COLLAPSE_AT = 120;
const MOVE_AWAY = 40;
// 접히는 애니메이션 길이 (global.css의 fresh-shrink와 같게). 끝난 뒤 알약으로 바꿔요
const SHRINK_MS = 200;

const todayKey = (now: Date) => {
  const p = kp(now);
  return `${p.y}-${pad(p.m)}-${pad(p.d)}`;
};

interface Props {
  count: number;
  highFit: number;
  now: Date;
  onShow: () => void;
}

export function NewPostsCard({ count, highFit, now, onShow }: Props) {
  const [mounted, setMounted] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const leaveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // 카드를 줄이는 애니메이션을 보여준 뒤 알약으로 바꿔요.
  // 동작 줄이기 설정이면 애니메이션이 꺼지므로 바로 바꿔요.
  const collapse = () => {
    if (leaveTimer.current) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setCollapsed(true);
      return;
    }
    setLeaving(true);
    leaveTimer.current = setTimeout(() => {
      leaveTimer.current = undefined;
      setLeaving(false);
      setCollapsed(true);
    }, SHRINK_MS);
  };
  useEffect(() => () => clearTimeout(leaveTimer.current), []);

  useEffect(() => {
    try {
      setDismissed(localStorage.getItem(DISMISS_KEY) === todayKey(now));
    } catch {
      /* 저장소를 못 쓰면 매번 보여줘요 */
    }
    setMounted(true);
    // 날짜가 바뀌면 다시 확인 (now는 60초마다 갱신)
  }, [now]);

  // 둘러보기 시작하면 접기. 처음에는 위에서 COLLAPSE_AT만큼 내려가면,
  // 사용자가 다시 펼친 뒤에는 그 자리에서 MOVE_AWAY 넘게 움직이면 접어요.
  // (부드러운 스크롤이 끝나기 전에 펼쳐도 곧바로 다시 접히지 않게)
  useEffect(() => {
    if (!mounted || dismissed || collapsed || leaving) return;
    const start = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (start <= COLLAPSE_AT ? y > COLLAPSE_AT : Math.abs(y - start) > MOVE_AWAY) collapse();
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [mounted, dismissed, collapsed, leaving]);

  if (!mounted || dismissed || count === 0) return null;

  const dismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, todayKey(now));
    } catch {
      /* 무시 */
    }
  };

  if (collapsed) {
    return (
      <aside className="fresh fresh-pill" aria-label="새로 들어온 공고">
        <button type="button" className="fresh-pill-btn" onClick={() => setCollapsed(false)} aria-expanded="false">
          새 공고 <span className="num">{count}</span>
        </button>
      </aside>
    );
  }

  return (
    <aside className={leaving ? 'fresh fresh-card is-leaving' : 'fresh fresh-card'} aria-label="새로 들어온 공고">
      <div className="fresh-text">
        <p className="fresh-title">
          새로 들어온 공고 <span className="num">{count}건</span>
        </p>
        {highFit > 0 && (
          <p className="fresh-sub">
            {highFit === count ? '모두 적합도 높은 공고예요' : `그중 적합도 높은 공고 ${highFit}건`}
          </p>
        )}
      </div>
      <div className="fresh-actions">
        <button
          type="button"
          className="fresh-go"
          onClick={() => {
            collapse();
            onShow();
          }}
        >
          새 공고만 보기
        </button>
        <button type="button" className="fresh-close" onClick={dismiss} aria-label="오늘은 그만 보기">
          <CloseIcon />
        </button>
      </div>
    </aside>
  );
}
