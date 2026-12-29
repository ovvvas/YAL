import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAppSettings } from '../../core/context/AppSettingsContext';
import { PageHeader } from '../../shared/layout/PageHeader';
import { SegmentedControl } from '../../shared/ui';
import { EquipmentPanel } from '../equipment/EquipmentPanel';
import {
  applyEquipmentPreset,
  createDefaultEquipmentProfile,
  getOwnedEquipmentIds,
  loadEquipmentProfile,
  saveEquipmentProfile,
} from '../equipment/equipmentRepository';
import type { EquipmentId, EquipmentPresetId, EquipmentProfile } from '../equipment/types';
import { ExercisesPanel } from '../exercises/ExercisesPanel';
import {
  deleteCustomExercise,
  loadAllExercises,
  upsertCustomExercise,
} from '../exercises/exerciseService';
import { SEED_EXERCISES } from '../exercises/seedExercises';
import type { Exercise } from '../exercises/types';

export interface LibraryViewProps {
  initialTab?: 'exercises' | 'equipment';
}

export function LibraryView({ initialTab = 'exercises' }: LibraryViewProps) {
  const { t } = useAppSettings();
  const [tab, setTab] = useState<'exercises' | 'equipment'>(initialTab);
  const [profile, setProfile] = useState<EquipmentProfile>(() => createDefaultEquipmentProfile());
  const [allExercises, setAllExercises] = useState<Exercise[]>(() => [...SEED_EXERCISES]);

  useEffect(() => {
    let active = true;
    void Promise.all([loadEquipmentProfile(), loadAllExercises()]).then(
      ([loadedProfile, loadedExercises]) => {
        if (!active) return;
        setProfile(loadedProfile);
        setAllExercises(loadedExercises);
      }
    );
    return () => {
      active = false;
    };
  }, []);

  const ownedEquipmentIds = useMemo(() => getOwnedEquipmentIds(profile), [profile]);

  const handleToggleEquipment = useCallback(
    (id: EquipmentId, owned: boolean) => {
      setProfile((prev) => {
        const next: EquipmentProfile = {
          ...prev,
          items: {
            ...prev.items,
            [id]: { ...prev.items[id], owned },
          },
          updatedAt: new Date().toISOString(),
        };
        void saveEquipmentProfile(next);
        return next;
      });
    },
    []
  );

  const handleUpdateNote = useCallback((id: EquipmentId, note: string) => {
    setProfile((prev) => {
      const next: EquipmentProfile = {
        ...prev,
        items: {
          ...prev.items,
          [id]: { ...prev.items[id], note },
        },
        updatedAt: new Date().toISOString(),
      };
      void saveEquipmentProfile(next);
      return next;
    });
  }, []);

  const handleApplyPreset = useCallback(
    (presetId: EquipmentPresetId) => {
      void applyEquipmentPreset(profile, presetId).then(setProfile);
    },
    [profile]
  );

  const handleSaveCustom = useCallback(async (exercise: Exercise) => {
    const customList = await upsertCustomExercise(exercise);
    setAllExercises([...customList, ...SEED_EXERCISES]);
  }, []);

  const handleDeleteCustom = useCallback(async (id: string) => {
    const customList = await deleteCustomExercise(id);
    setAllExercises([...customList, ...SEED_EXERCISES]);
  }, []);

  return (
    <div className="space-y-5">
      <PageHeader title={t('library.title')} subtitle={t('library.subtitle')} />

      <div className="max-w-sm">
        <SegmentedControl<'exercises' | 'equipment'>
          ariaLabel={t('library.title')}
          value={tab}
          onChange={setTab}
          fullWidth
          options={[
            { value: 'exercises', label: t('library.tabExercises') },
            { value: 'equipment', label: t('library.tabEquipment') },
          ]}
        />
      </div>

      {tab === 'exercises' ? (
        <ExercisesPanel
          allExercises={allExercises}
          ownedEquipmentIds={ownedEquipmentIds}
          onSaveCustom={handleSaveCustom}
          onDeleteCustom={handleDeleteCustom}
        />
      ) : (
        <EquipmentPanel
          profile={profile}
          allExercises={allExercises}
          onToggleItem={handleToggleEquipment}
          onUpdateNote={handleUpdateNote}
          onApplyPreset={handleApplyPreset}
        />
      )}
    </div>
  );
}
