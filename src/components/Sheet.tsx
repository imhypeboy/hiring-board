import { useEffect, useRef, type ReactNode, type RefObject } from 'react';

interface Props {
  open: boolean;
  onClose: () => void;
  labelledBy: string;
  className?: string;
  /** 열릴 때 포커스할 요소. 없으면 첫 포커스 가능한 요소 */
  initialFocus?: RefObject<HTMLElement | null>;
  /** 닫힐 때 포커스를 돌려줄 요소 */
  returnFocus?: RefObject<HTMLElement | null>;
  children: ReactNode;
}

const FOCUSABLE = 'a[href],button:not([disabled]),input,select,textarea,summary';

/** 바텀시트 모달: 포커스 트랩, ESC·바깥 클릭으로 닫기, 배경 스크롤 잠금 */
export function Sheet({ open, onClose, labelledBy, className = '', initialFocus, returnFocus, children }: Props) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    document.body.classList.add('locked');
    const t = window.setTimeout(() => {
      const first = ref.current?.querySelector<HTMLElement>(FOCUSABLE);
      (initialFocus?.current ?? first)?.focus();
    }, 30);
    const back = returnFocus?.current;
    return () => {
      window.clearTimeout(t);
      document.body.classList.remove('locked');
      if (back && document.contains(back)) back.focus();
    };
  }, [open, initialFocus, returnFocus]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key !== 'Tab' || !ref.current) return;
      const f = [...ref.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null);
      if (!f.length) return;
      const first = f[0]!;
      const last = f[f.length - 1]!;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="scrim"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div ref={ref} className={`sheet ${className}`} role="dialog" aria-modal="true" aria-labelledby={labelledBy}>
        {children}
      </div>
    </div>
  );
}
