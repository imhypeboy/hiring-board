import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

interface ToastAction {
  label: string;
  fn: () => void;
}
interface ToastState {
  id: number;
  msg: string;
  action?: ToastAction;
}

const Ctx = createContext<(msg: string, action?: ToastAction) => void>(() => {});
export const useToast = () => useContext(Ctx);

/** 하단 토스트. 되돌리기 같은 버튼이 있으면 5초, 없으면 2.4초 뒤 사라져요 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [t, setT] = useState<ToastState | null>(null);
  const seq = useRef(0);

  const show = useCallback((msg: string, action?: ToastAction) => setT({ id: ++seq.current, msg, action }), []);

  useEffect(() => {
    if (!t) return;
    const timer = window.setTimeout(() => setT(null), t.action ? 5000 : 2400);
    return () => window.clearTimeout(timer);
  }, [t]);

  return (
    <Ctx.Provider value={show}>
      {children}
      {t && (
        <div className="toast" role="status" key={t.id}>
          <span>{t.msg}</span>
          {t.action && (
            <button
              type="button"
              onClick={() => {
                const fn = t.action!.fn;
                setT(null);
                fn();
              }}
            >
              {t.action.label}
            </button>
          )}
        </div>
      )}
    </Ctx.Provider>
  );
}
