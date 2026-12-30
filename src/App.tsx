import { useCallback, useEffect, useState } from 'react';
import { AppSettingsProvider, useAppSettings } from './core/context/AppSettingsContext';
import { eventBus } from './core/events/eventBus';
import type { NavRoute } from './core/types';
import { ChallengesView } from './features/challenges/ChallengesView';
import type { ChallengeId } from './features/challenges/types';
import { DashboardView } from './features/dashboard/DashboardView';
import { LibraryView } from './features/library/LibraryView';
import { ProfileView } from './features/profile/ProfileView';
import { SettingsView } from './features/settings';
import { TimerView } from './features/timer/TimerView';
import { WorkoutsView, type WorkoutsTab } from './features/workouts/WorkoutsView';
import { AppShell } from './shared/layout/AppShell';
import { ErrorBoundary, ToastProvider } from './shared/ui';

const VALID_ROUTES: readonly NavRoute[] = [
  'dashboard',
  'workouts',
  'timer',
  'library',
  'challenges',
  'profile',
  'settings',
];

function parseHashRoute(): NavRoute {
  if (typeof window === 'undefined') return 'dashboard';
  const raw = window.location.hash.replace(/^#\/?/, '').toLowerCase();
  if ((VALID_ROUTES as readonly string[]).includes(raw)) {
    return raw as NavRoute;
  }
  return 'dashboard';
}

function YalApplication() {
  const { settings } = useAppSettings();
  const [route, setRoute] = useState<NavRoute>(() => parseHashRoute());
  const [pendingChallengeId, setPendingChallengeId] = useState<ChallengeId | null>(null);
  const [pendingWorkoutsTab, setPendingWorkoutsTab] = useState<WorkoutsTab | null>(null);
  const [pendingRoutineId, setPendingRoutineId] = useState<string | null>(null);

  const navigate = useCallback((next: NavRoute) => {
    setRoute(next);
    if (window.location.hash !== `#/${next}`) {
      window.location.hash = `/${next}`;
    }
    eventBus.emit('nav:changed', next);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleStartChallenge = useCallback(
    (challengeId: ChallengeId) => {
      setPendingChallengeId(challengeId);
      navigate('challenges');
    },
    [navigate]
  );

  const handleStartRoutine = useCallback(
    (routineId: string) => {
      setPendingWorkoutsTab('routines');
      setPendingRoutineId(routineId);
      navigate('workouts');
    },
    [navigate]
  );

  const handleOpenSchedule = useCallback(() => {
    setPendingWorkoutsTab('schedule');
    setPendingRoutineId(null);
    navigate('workouts');
  }, [navigate]);

  useEffect(() => {
    const onHashChange = () => {
      setRoute(parseHashRoute());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  return (
    <AppShell activeRoute={route} onNavigate={navigate}>
      <ErrorBoundary language={settings.language} resetKey={route}>
        {route === 'dashboard' && (
          <DashboardView
            onNavigate={navigate}
            onStartChallenge={handleStartChallenge}
            onStartRoutine={handleStartRoutine}
            onOpenSchedule={handleOpenSchedule}
          />
        )}
        {route === 'workouts' && (
          <WorkoutsView
            onNavigate={navigate}
            initialTab={pendingWorkoutsTab}
            initialRoutineId={pendingRoutineId}
            onConsumedInitial={() => {
              setPendingWorkoutsTab(null);
              setPendingRoutineId(null);
            }}
          />
        )}
        {route === 'timer' && <TimerView onNavigate={navigate} />}
        {route === 'library' && <LibraryView />}
        {route === 'challenges' && (
          <ChallengesView
            initialChallengeId={pendingChallengeId}
            onConsumedInitial={() => setPendingChallengeId(null)}
          />
        )}
        {route === 'profile' && <ProfileView />}
        {route === 'settings' && <SettingsView />}
      </ErrorBoundary>
    </AppShell>
  );
}

export default function App() {
  return (
    <AppSettingsProvider>
      <ToastProvider>
        <YalApplication />
      </ToastProvider>
    </AppSettingsProvider>
  );
}
