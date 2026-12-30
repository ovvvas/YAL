import { useCallback, useEffect, useMemo, useState } from 'react';
import { BookOpen } from 'lucide-react';
import { useAppSettings } from '../../core/context/AppSettingsContext';
import type { NavRoute } from '../../core/types';
import { PageHeader } from '../../shared/layout/PageHeader';
import { Button, SegmentedControl } from '../../shared/ui';
import {
  getOwnedEquipmentIds,
  loadEquipmentProfile,
} from '../equipment/equipmentRepository';
import type { EquipmentId } from '../equipment/types';
import { loadAllExercises } from '../exercises/exerciseService';
import { SEED_EXERCISES } from '../exercises/seedExercises';
import type { Exercise } from '../exercises/types';
import { QuickWorkoutPanel } from '../quick-workout/QuickWorkoutPanel';
import { loadRoutines, RoutinesView, routineToWod } from '../routines';
import { SEED_WODS } from '../wods/seedWods';
import { WodLibraryPanel } from '../wods/WodLibraryPanel';
import { loadFavoriteWodIds, toggleFavoriteWodId } from '../wods/wodRepository';
import type { Wod } from '../wods/types';
import { WodRunnerView } from './WodRunnerView';

export type WorkoutsTab = 'wods' | 'quick' | 'routines' | 'schedule';

export interface WorkoutsViewProps {
  onNavigate: (route: NavRoute) => void;
  initialTab?: WorkoutsTab | null;
  initialRoutineId?: string | null;
  onConsumedInitial?: () => void;
}

export function WorkoutsView({
  onNavigate,
  initialTab = null,
  initialRoutineId = null,
  onConsumedInitial,
}: WorkoutsViewProps) {
  const { t } = useAppSettings();
  const [tab, setTab] = useState<WorkoutsTab>('wods');
  const [ownedEquipmentIds, setOwnedEquipmentIds] = useState<EquipmentId[]>([]);
  const [allExercises, setAllExercises] = useState<Exercise[]>(() => [...SEED_EXERCISES]);
  const [favoriteList, setFavoriteList] = useState<string[]>([]);
  const [activeRun, setActiveRun] = useState<{
    wod: Wod;
    source: 'library' | 'quick-generator';
  } | null>(null);

  useEffect(() => {
    let active = true;
    void Promise.all([
      loadEquipmentProfile(),
      loadAllExercises(),
      loadFavoriteWodIds(),
    ]).then(([profile, exercises, favs]) => {
      if (!active) return;
      setOwnedEquipmentIds(getOwnedEquipmentIds(profile));
      setAllExercises(exercises);
      setFavoriteList(favs);
    });
    return () => {
      active = false;
    };
  }, []);

  const exercisesById = useMemo(
    () => new Map(allExercises.map((ex) => [ex.id, ex])),
    [allExercises]
  );

  // Handle deep-links from Dashboard's Today's Plan card
  useEffect(() => {
    if (!initialTab && !initialRoutineId) return;
    if (initialTab) setTab(initialTab);
    if (initialRoutineId) {
      void loadRoutines().then((list) => {
        const found = list.find((r) => r.id === initialRoutineId);
        if (found) {
          setActiveRun({
            wod: routineToWod(found, exercisesById),
            source: 'quick-generator',
          });
        }
      });
    }
    onConsumedInitial?.();
  }, [initialTab, initialRoutineId, exercisesById, onConsumedInitial]);

  const ownedSet = useMemo(() => new Set<string>(ownedEquipmentIds), [ownedEquipmentIds]);
  const favoriteIds = useMemo(() => new Set<string>(favoriteList), [favoriteList]);

  const handleToggleFavorite = useCallback((id: string) => {
    void toggleFavoriteWodId(id).then(setFavoriteList);
  }, []);

  if (activeRun) {
    return (
      <WodRunnerView
        wod={activeRun.wod}
        source={activeRun.source}
        exercisesById={exercisesById}
        ownedEquipmentIds={ownedSet}
        onExit={() => setActiveRun(null)}
      />
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('workouts.title')}
        subtitle={t('workouts.subtitle')}
        action={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onNavigate('library')}
            iconStart={<BookOpen className="w-4 h-4" />}
          >
            {t('workouts.openLibrary')}
          </Button>
        }
      />

      <div className="overflow-x-auto pb-1">
        <SegmentedControl<WorkoutsTab>
          ariaLabel={t('workouts.title')}
          value={tab}
          onChange={setTab}
          fullWidth
          options={[
            { value: 'wods', label: t('workouts.tabWods') },
            { value: 'quick', label: t('workouts.tabQuick') },
            { value: 'routines', label: t('routines.subTabList') },
            { value: 'schedule', label: t('routines.subTabSchedule') },
          ]}
        />
      </div>

      {tab === 'wods' ? (
        <WodLibraryPanel
          wods={SEED_WODS}
          exercisesById={exercisesById}
          ownedEquipmentIds={ownedEquipmentIds}
          favoriteIds={favoriteIds}
          onToggleFavorite={handleToggleFavorite}
          onStartWod={(wod) => setActiveRun({ wod, source: 'library' })}
        />
      ) : tab === 'quick' ? (
        <QuickWorkoutPanel
          allExercises={allExercises}
          exercisesById={exercisesById}
          savedEquipmentIds={ownedEquipmentIds}
          onStartWod={(wod) => setActiveRun({ wod, source: 'quick-generator' })}
        />
      ) : (
        <RoutinesView
          initialSubTab={tab === 'schedule' ? 'schedule' : 'list'}
          exercises={allExercises}
          exercisesById={exercisesById}
          onStartRoutine={(routine) =>
            setActiveRun({
              wod: routineToWod(routine, exercisesById),
              source: 'quick-generator',
            })
          }
        />
      )}
    </div>
  );
}
