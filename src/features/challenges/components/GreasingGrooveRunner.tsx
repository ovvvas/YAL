import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, CheckCircle2, Minus, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { triggerHaptic } from '../../../core/audio/feedbackService';
import { useAppSettings } from '../../../core/context/AppSettingsContext';
import { localizeDigits } from '../../../core/utils/format';
import { Button, Card, CardDivider, useToast } from '../../../shared/ui';
import { isIsometricExercise } from '../../exercises/exerciseService';
import type { Exercise } from '../../exercises/types';
import {
  appendChallengeLog,
  createDefaultGtgSession,
  loadGtgDailySession,
  saveGtgDailySession,
} from '../storage/challengeRepository';
import type { GtgDailySession, GtgExerciseTarget } from '../types';
import { ExerciseSelectField } from './ExerciseSelectField';

export interface GreasingGrooveRunnerProps {
  exercises: readonly Exercise[];
  onBack: () => void;
  onLogged?: () => void;
}

export function GreasingGrooveRunner({
  exercises,
  onBack,
  onLogged,
}: GreasingGrooveRunnerProps) {
  const { settings, t } = useAppSettings();
  const { showToast } = useToast();

  const [session, setSession] = useState<GtgDailySession | null>(null);
  const [newExerciseId, setNewExerciseId] = useState('bw-air-squat');
  const [nowTs, setNowTs] = useState(() => Date.now());

  const exerciseMap = useMemo(() => {
    const map = new Map<string, Exercise>();
    exercises.forEach((ex) => map.set(ex.id, ex));
    return map;
  }, [exercises]);

  const getExerciseName = useCallback(
    (id: string) => exerciseMap.get(id)?.name[settings.language] ?? id,
    [exerciseMap, settings.language]
  );

  const isTargetIsometric = useCallback(
    (id: string) => {
      const ex = exerciseMap.get(id);
      return Boolean(ex && isIsometricExercise(ex));
    },
    [exerciseMap]
  );

  useEffect(() => {
    let active = true;
    void loadGtgDailySession().then((loaded) => {
      if (active) setSession(loaded);
    });
    return () => {
      active = false;
    };
  }, []);

  // Gentle passive clock refresh every 30s for elapsed-since-last-set readout
  useEffect(() => {
    const id = window.setInterval(() => setNowTs(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);

  const persist = useCallback((next: GtgDailySession) => {
    setSession(next);
    void saveGtgDailySession(next);
  }, []);

  if (!session) {
    return (
      <Card className="py-12 text-center text-sm text-[var(--text-muted)]">
        {t('common.loading')}
      </Card>
    );
  }

  const updateTarget = (index: number, patch: Partial<GtgExerciseTarget>) => {
    const nextTargets = session.targets.map((item, i) =>
      i === index ? { ...item, ...patch } : item
    );
    persist({ ...session, targets: nextTargets });
  };

  const handleLogSet = (index: number) => {
    const current = session.targets[index];
    if (!current) return;
    triggerHaptic('light', settings);
    updateTarget(index, {
      completedSets: current.completedSets + 1,
      lastLoggedAt: new Date().toISOString(),
    });
    setNowTs(Date.now());
  };

  const handleUndoSet = (index: number) => {
    const current = session.targets[index];
    if (!current || current.completedSets <= 0) return;
    updateTarget(index, {
      completedSets: current.completedSets - 1,
    });
  };

  const handleAddTarget = () => {
    if (session.targets.some((x) => x.exerciseId === newExerciseId)) return;
    const isIso = isTargetIsometric(newExerciseId);
    const next: GtgDailySession = {
      ...session,
      targets: [
        ...session.targets,
        {
          exerciseId: newExerciseId,
          targetSets: 10,
          repsPerSet: isIso ? 30 : 10,
          completedSets: 0,
          lastLoggedAt: null,
        },
      ],
    };
    persist(next);
  };

  const handleRemoveTarget = (index: number) => {
    const nextTargets = session.targets.filter((_, i) => i !== index);
    persist({ ...session, targets: nextTargets });
  };

  const handleResetDay = () => {
    const fresh = createDefaultGtgSession(session.dateKey);
    persist(fresh);
  };

  const totalCompletedSets = session.targets.reduce((sum, x) => sum + x.completedSets, 0);
  const totalTargetSets = session.targets.reduce((sum, x) => sum + x.targetSets, 0);
  const totalVolumeReps = session.targets.reduce(
    (sum, x) => sum + (isTargetIsometric(x.exerciseId) ? 0 : x.completedSets * x.repsPerSet),
    0
  );
  const totalHoldSeconds = session.targets.reduce(
    (sum, x) => sum + (isTargetIsometric(x.exerciseId) ? x.completedSets * x.repsPerSet : 0),
    0
  );

  const handleFinishDay = async () => {
    if (totalCompletedSets === 0) return;
    await appendChallengeLog({
      id: `gtg-${Date.now()}`,
      challengeId: 'greasing-groove',
      startedAt: `${session.dateKey}T00:00:00.000Z`,
      endedAt: new Date().toISOString(),
      totalElapsedMs: 0,
      totalReps: totalVolumeReps,
      completedUnits: totalCompletedSets,
      totalUnits: Math.max(totalTargetSets, totalCompletedSets),
      splits: session.targets.map((tgt) => ({
        label: getExerciseName(tgt.exerciseId),
        durationMs: 0,
        reps: isTargetIsometric(tgt.exerciseId) ? 0 : tgt.completedSets * tgt.repsPerSet,
        timestampMs: 0,
      })),
      metrics: {
        dateKey: session.dateKey,
        ...(totalHoldSeconds > 0 ? { totalHoldSeconds } : {}),
      },
    });
    showToast(t('challenges.savedToast'), 'success');
    onLogged?.();
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <Button
          variant="ghost"
          size="sm"
          onClick={onBack}
          iconStart={<ArrowLeft className="w-4 h-4 rtl-flip" />}
        >
          {t('challenges.backToList')}
        </Button>
        <span dir="ltr" className="font-num text-xs text-[var(--text-muted)]">
          {t('challenge.gtg.today')} · {localizeDigits(session.dateKey, settings.numeralStyle)}
        </span>
      </div>

      {/* Overview Card */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-[var(--text-primary)]">
              {t('challenge.greasing-groove.title')}
            </h2>
            <p className="text-sm text-[var(--text-secondary)] mt-1">
              {t('challenge.greasing-groove.desc')}
            </p>
          </div>
          <div className="text-end">
            <div className="text-xs text-[var(--text-muted)]">
              {t('challenge.gtg.totalVolume')}
            </div>
            <div className="font-num text-2xl font-bold text-[var(--accent)]">
              {localizeDigits(totalVolumeReps, settings.numeralStyle)}{' '}
              <span className="text-sm font-normal text-[var(--text-muted)]">
                {t('challenges.repsUnit')}
              </span>
            </div>
            {totalHoldSeconds > 0 && (
              <div className="font-num text-sm font-semibold text-[#B45309] mt-0.5">
                {localizeDigits(totalHoldSeconds, settings.numeralStyle)}{' '}
                {t('challenge.dop.unitSeconds')} · {t('challenge.gtg.holdVolume')}
              </div>
            )}
          </div>
        </div>

        <CardDivider />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label
            htmlFor="gtg-reminder"
            className="text-xs font-medium text-[var(--text-secondary)]"
          >
            {t('challenge.gtg.reminderInterval')}
          </label>
          <select
            id="gtg-reminder"
            value={session.reminderIntervalMin}
            onChange={(e) =>
              persist({ ...session, reminderIntervalMin: Number(e.target.value) })
            }
            className="yal-focus min-h-[40px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm font-num text-[var(--text-primary)] cursor-pointer"
          >
            {[30, 45, 60, 90, 120].map((min) => (
              <option key={min} value={min}>
                {localizeDigits(min, settings.numeralStyle)}
              </option>
            ))}
          </select>
        </div>
      </Card>

      {/* Exercise Progress Cards */}
      <div className="space-y-4">
        {session.targets.map((tgt, idx) => {
          const pct = Math.min(
            100,
            tgt.targetSets > 0 ? Math.round((tgt.completedSets / tgt.targetSets) * 100) : 0
          );
          const minSinceLast = tgt.lastLoggedAt
            ? Math.max(0, Math.floor((nowTs - new Date(tgt.lastLoggedAt).getTime()) / 60000))
            : null;
          const reminderDue =
            minSinceLast !== null &&
            minSinceLast >= session.reminderIntervalMin &&
            tgt.completedSets < tgt.targetSets;

          const isIso = isTargetIsometric(tgt.exerciseId);
          const unitLabel = isIso ? t('challenge.dop.unitSeconds') : t('challenges.repsUnit');
          const perSetLabel = isIso ? t('challenge.gtg.secPerSet') : t('challenge.gtg.repsPerSet');

          return (
            <Card key={tgt.exerciseId} className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-base font-semibold text-[var(--text-primary)] truncate">
                    {getExerciseName(tgt.exerciseId)}
                  </h3>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5">
                    {minSinceLast === null
                      ? t('challenge.gtg.noSetYet')
                      : t('challenge.gtg.lastSetAgo', {
                          min: localizeDigits(minSinceLast, settings.numeralStyle),
                        })}
                    {reminderDue && (
                      <span className="text-[var(--accent)] font-medium">
                        {' '}
                        · {t('challenge.gtg.reminderDue')}
                      </span>
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleRemoveTarget(idx)}
                  aria-label={t('challenge.gtg.remove')}
                  className="yal-focus min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl text-[var(--text-muted)] hover:text-[var(--danger)] hover:bg-[var(--bg-surface-muted)] transition-colors cursor-pointer shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-num">
                  <span className="text-[var(--text-secondary)]">
                    {localizeDigits(tgt.completedSets, settings.numeralStyle)} /{' '}
                    {localizeDigits(tgt.targetSets, settings.numeralStyle)} sets
                  </span>
                  <span className="font-semibold text-[var(--text-primary)]">
                    {localizeDigits(tgt.completedSets * tgt.repsPerSet, settings.numeralStyle)}{' '}
                    {unitLabel}
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-[var(--bg-surface-muted)] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[var(--accent)] transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="flex items-center justify-between gap-2 rounded-xl bg-[var(--bg-surface-muted)] px-3 py-2">
                  <span className="text-[var(--text-muted)]">{t('challenge.gtg.targetSets')}</span>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={tgt.targetSets}
                    onChange={(e) =>
                      updateTarget(idx, { targetSets: Math.max(1, Number(e.target.value) || 1) })
                    }
                    className="w-14 bg-transparent text-end font-num font-semibold text-[var(--text-primary)] outline-none"
                  />
                </div>
                <div className="flex items-center justify-between gap-2 rounded-xl bg-[var(--bg-surface-muted)] px-3 py-2">
                  <span className="text-[var(--text-muted)]">{perSetLabel}</span>
                  <input
                    type="number"
                    min={1}
                    max={isIso ? 600 : 200}
                    value={tgt.repsPerSet}
                    onChange={(e) =>
                      updateTarget(idx, { repsPerSet: Math.max(1, Number(e.target.value) || 1) })
                    }
                    className="w-14 bg-transparent text-end font-num font-semibold text-[var(--text-primary)] outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center gap-3">
                <Button
                  variant="primary"
                  fullWidth
                  className="min-h-[48px]"
                  onClick={() => handleLogSet(idx)}
                  iconStart={<Plus className="w-4 h-4" />}
                >
                  {t('challenge.gtg.logSet')} (
                  {localizeDigits(tgt.repsPerSet, settings.numeralStyle)} {unitLabel})
                </Button>
                <Button
                  variant="secondary"
                  disabled={tgt.completedSets <= 0}
                  onClick={() => handleUndoSet(idx)}
                  aria-label={t('challenge.gtg.undoSet')}
                >
                  <Minus className="w-4 h-4" />
                </Button>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Add Exercise */}
      <Card className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-end gap-3">
          <div className="flex-1">
            <ExerciseSelectField
              id="gtg-add-exercise"
              label={t('challenge.gtg.addExercise')}
              value={newExerciseId}
              exercises={exercises}
              onChange={setNewExerciseId}
            />
          </div>
          <Button
            variant="secondary"
            onClick={handleAddTarget}
            iconStart={<Plus className="w-4 h-4" />}
          >
            {t('challenge.gtg.addExercise')}
          </Button>
        </div>
      </Card>

      {/* Day actions */}
      <div className="flex flex-wrap gap-3">
        <Button
          variant="primary"
          disabled={totalCompletedSets === 0}
          onClick={() => void handleFinishDay()}
          iconStart={<CheckCircle2 className="w-4 h-4" />}
        >
          {t('challenge.gtg.finishDay')}
        </Button>
        <Button
          variant="secondary"
          onClick={handleResetDay}
          iconStart={<RotateCcw className="w-4 h-4" />}
        >
          {t('challenge.gtg.resetDay')}
        </Button>
      </div>
    </div>
  );
}
