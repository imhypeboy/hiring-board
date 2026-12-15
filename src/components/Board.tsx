'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Header } from './Header';
import { NotificationSheet } from './NotificationSheet';
import { PostFeed } from './PostFeed';
import { ToastProvider, useToast } from './Toast';
import { useBoardData } from '../hooks/useBoardData';
import { useNow } from '../hooks/useNow';
import { useReadSet } from '../hooks/useReadSet';
import { useTheme } from '../hooks/useTheme';
import { agendaItems, splitAgenda } from '../lib/agenda';
import { buildNotifs } from '../lib/notifs';
import { buildRail } from '../lib/rail';
import { EXTERNAL } from '../lib/safe';

// 포트폴리오에서 들어온 사람이 만든 사람과 다른 프로젝트로 돌아갈 수 있게
const PORTFOLIO_URL = 'https://developer-portfolio-seven-blue.vercel.app/';

function App() {
  const now = useNow();
  const { state, posts, sources, apps, reload } = useBoardData();
  const { theme, manual, toggle } = useTheme();
  const { read, markRead } = useReadSet();
  const toast = useToast();
  const [notifOpen, setNotifOpen] = useState(false);
  const bellRef = useRef<HTMLButtonElement>(null);
  const ready = state === 'ready';

  // 날짜 버튼과 헤드라인은 검색 가능한 공고만 집계해요.
  const days = useMemo(() => buildRail([], posts, now), [posts, now]);
  const agenda = useMemo(() => agendaItems(apps, posts, now), [apps, posts, now]);
  const split = useMemo(() => splitAgenda(agenda, now), [agenda, now]);
  const notifs = useMemo(() => buildNotifs(apps, posts, now), [apps, posts, now]);
  const unread = notifs.filter((n) => !read.has(n.id)).length;

  // 열어 둔 사이 안 읽은 알림이 늘면 토스트로 알려요 (첫 로딩은 제외)
  const lastUnread = useRef<number | null>(null);
  useEffect(() => {
    if (!ready) return;
    if (lastUnread.current !== null && unread > lastUnread.current)
      toast(`새 알림 ${unread - lastUnread.current}건이 도착했어요`);
    lastUnread.current = unread;
  }, [ready, unread, toast]);

  return (
    <>
      <Header
        state={state}
        unread={unread}
        onBell={() => setNotifOpen(true)}
        bellRef={bellRef}
        theme={theme}
        manualTheme={manual}
        onToggleTheme={toggle}
      />
      <main className="wrap">
        <nav aria-label="공채 보드 실험 기능">
          <Link href="/evidence-search" prefetch={false} className="btn secondary small">
            근거 검색 실험 <span className="badge b-near">가상 공고</span>
          </Link>
        </nav>
        <PostFeed
          posts={posts}
          apps={apps}
          sources={sources}
          onReload={reload}
          state={state}
          now={now}
          days={days}
          split={split}
        />
      </main>
      <footer className="site-foot">
        <span>
          만든 사람 강종호 ·{' '}
          <a className="foot-link" href={PORTFOLIO_URL} {...EXTERNAL}>
            포트폴리오 보기
          </a>
        </span>
        <span>© 2026 imhypeboy. All rights reserved.</span>
      </footer>
      <NotificationSheet
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
        notifs={notifs}
        read={read}
        onRead={markRead}
        returnFocus={bellRef}
      />
    </>
  );
}

/** 화면 전체. 브라우저에서만 도는 상태(시각·테마·localStorage)가 많아서 클라이언트 컴포넌트로 둬요 */
export function Board() {
  return (
    <ToastProvider>
      <App />
    </ToastProvider>
  );
}
