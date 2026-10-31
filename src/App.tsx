import { useEffect, useMemo, useRef, useState } from 'react';
import { AgendaList } from './components/AgendaList';
import { Header } from './components/Header';
import { NotificationSheet } from './components/NotificationSheet';
import { PostFeed } from './components/PostFeed';
import { SeasonPanel } from './components/SeasonPanel';
import { useToast } from './components/Toast';
import { useBoardData } from './hooks/useBoardData';
import { useNow } from './hooks/useNow';
import { useReadSet } from './hooks/useReadSet';
import { useTheme } from './hooks/useTheme';
import { agendaItems, splitAgenda } from './lib/agenda';
import { buildNotifs } from './lib/notifs';
import { countHighFit } from './lib/posts';
import { buildRail } from './lib/rail';

export function App() {
  const now = useNow();
  const { state, posts, radar, apps } = useBoardData();
  const { theme, manual, toggle } = useTheme();
  const { read, markRead } = useReadSet();
  const toast = useToast();
  const [notifOpen, setNotifOpen] = useState(false);
  const bellRef = useRef<HTMLButtonElement>(null);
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

  return (
    <>
      <div className="wrap">
        <Header
          state={state}
          unread={unread}
          onBell={() => setNotifOpen(true)}
          bellRef={bellRef}
          theme={theme}
          manualTheme={manual}
          onToggleTheme={toggle}
        />
        <SeasonPanel
          now={now}
          days={days}
          ready={ready}
          soonCount={split.soonCount}
          highFit={ready ? countHighFit(posts, now) : null}
        />
        <div className="grid">
          <div className="col">
            <AgendaList split={split} total={agenda.length} ready={ready} now={now} />
          </div>
          <div className="col">
            <PostFeed posts={posts} apps={apps} radar={radar} state={state} now={now} />
            <p className="foot">
              GitHub 공개용 정적 스냅샷이에요. 채용공고 데이터만 담겨 있고(지원 기록 제외), public/data/postings.json을
              바꾸면 화면도 바뀌어요.
            </p>
          </div>
        </div>
      </div>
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
