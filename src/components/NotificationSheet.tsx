import { useRef, type RefObject } from 'react';
import type { Notif } from '../lib/notifs';
import { EXTERNAL } from '../lib/safe';
import { CloseIcon } from './Icons';
import { Sheet } from './Sheet';

interface Props {
  open: boolean;
  onClose: () => void;
  notifs: Notif[];
  read: Set<string>;
  onRead: (ids: string[]) => void;
  returnFocus: RefObject<HTMLElement>;
}

export function NotificationSheet({ open, onClose, notifs, read, onRead, returnFocus }: Props) {
  const readAllRef = useRef<HTMLButtonElement>(null);
  const unread = notifs.filter((n) => !read.has(n.id)).length;

  return (
    <Sheet
      open={open}
      onClose={onClose}
      labelledBy="nTitle"
      className="notif"
      initialFocus={readAllRef}
      returnFocus={returnFocus}
    >
      <div>
        <div className="grab" />
        <div className="nhead">
          <h2 id="nTitle">알림</h2>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              ref={readAllRef}
              className="btn secondary small"
              type="button"
              disabled={!unread}
              onClick={() => onRead(notifs.map((n) => n.id))}
            >
              모두 읽음
            </button>
            <button className="icon-btn" type="button" onClick={onClose} aria-label="닫기">
              <CloseIcon />
            </button>
          </div>
        </div>
      </div>
      <ul className="nlist">
        {notifs.length ? (
          notifs.map((n) => {
            const cls = `nitem${read.has(n.id) ? '' : ' unread'}`;
            const inner = (
              <>
                <span className={`ndot ${n.cls}`} aria-hidden="true" />
                <span className="ntxt">
                  <span className="nt">{n.title}</span>
                  <span className="ns">{n.sub}</span>
                </span>
                <span className={`nd num ${n.tcls}`}>{n.tag}</span>
              </>
            );
            return (
              <li key={n.id}>
                {n.url ? (
                  <a className={cls} href={n.url} {...EXTERNAL} onClick={() => onRead([n.id])}>
                    {inner}
                  </a>
                ) : (
                  <button className={cls} type="button" onClick={() => onRead([n.id])}>
                    {inner}
                  </button>
                )}
              </li>
            );
          })
        ) : (
          <li className="empty">지금은 새 알림이 없어요</li>
        )}
      </ul>
      <div className="nfoot">
        마감이 하루 남으면 같은 항목이 다시 알림으로 올라와요. 읽음 표시는 이 브라우저에만 저장돼요.
      </div>
    </Sheet>
  );
}
