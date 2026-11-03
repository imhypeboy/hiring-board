'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { AgendaList } from './AgendaList';
import { Header } from './Header';
import { NotificationSheet } from './NotificationSheet';
import { NewPostsCard } from './NewPostsCard';
import { PostFeed } from './PostFeed';
import { DeadlineRail, Hero } from './SeasonPanel';
import { ToastProvider, useToast } from './Toast';
import { useBoardData } from '../hooks/useBoardData';
import { useNow } from '../hooks/useNow';
import { useReadSet } from '../hooks/useReadSet';
import { useTheme } from '../hooks/useTheme';
import { agendaItems, splitAgenda } from '../lib/agenda';
import { buildNotifs } from '../lib/notifs';
import { countHighFit, summarizeFresh, type PostFilter } from '../lib/posts';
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
  const [feedFilter, setFeedFilter] = useState<PostFilter>('all');
  const ready = state === 'ready';

  const days = useMemo(() => buildRail(apps, posts, now), [apps, posts, now]);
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

  const fresh = useMemo(() => summarizeFresh(posts, now), [posts, now]);
  // 새 공고 카드의 버튼: 공고 목록을 "새로 들어온"으로 바꾸고 그 자리로 이동
  const showFresh = () => {
    setFeedFilter('fresh');
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.getElementById('poTitle')?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  };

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
        <Hero now={now} days={days} ready={ready} highFit={ready ? countHighFit(posts, now) : null} />
        <AgendaList split={split} ready={ready} now={now} />
        <DeadlineRail days={days} />
        <PostFeed
          posts={posts}
          apps={apps}
          sources={sources}
          onReload={reload}
          state={state}
          now={now}
          filter={feedFilter}
          onFilterChange={setFeedFilter}
        />
      </main>
      <footer className="site-foot">
        <span>
          만든 사람 강종호 ·{' '}
          <a className="foot-link" href={PORTFOLIO_URL} {...EXTERNAL}>
            포트폴리오 보기 ↗
          </a>
        </span>
        <span>© 2026 imhypeboy. All rights reserved.</span>
      </footer>
      {ready && <NewPostsCard count={fresh.count} highFit={fresh.highFit} now={now} onShow={showFresh} />}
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
