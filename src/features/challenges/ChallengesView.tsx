import { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  Clock,
  Flame,
  Layers,
  ListOrdered,
  Repeat,
  Shield,
  Spade,
  TrendingUp,
  Waves,
} from 'lucide-react';
import { useAppSettings } from '../../core/context/AppSettingsContext';
import { eventBus } from '../../core/events/eventBus';
import { localizeDigits } from '../../core/utils/format';
import { PageHeader } from '../../shared/layout/PageHeader';
import { Card, CardDivider } from '../../shared/ui';
import { loadAllExercises } from '../exercises/exerciseService';
import type { Exercise } from '../exercises/types';
import { formatClockMs } from '../timer/engine/formatClock';
import { DeckOfPainRunner } from './components/DeckOfPainRunner';
import { GreasingGrooveRunner } from './components/GreasingGrooveRunner';
import { IranianPushupChallenge } from './components/IranianPushupChallenge';
import { StepChallengeRunner } from './components/StepChallengeRunner';
import { loadChallengeLogs } from './storage/challengeRepository';
import type { ChallengeId, ChallengeLogEntry } from './types';

interface ChallengeMeta {
  id: ChallengeId;
  icon: typeof Spade;
}

const CHALLENGE_CATALOG: readonly ChallengeMeta[] = [
  { id: 'deck-of-pain', icon: Spade },
  { id: 'juarez-valley', icon: Repeat },
  { id: 'ladder', icon: TrendingUp },
  { id: 'mike-tyson', icon: Flame },
  { id: 'greasing-groove', icon: Clock },
  { id: 'wave-after-wave', icon: Waves },
  { id: 'five-hundred', icon: Layers },
  { id: 'persian-push-up', icon: Shield },
  { id: 'haft-khan', icon: ListOrdered },
];

export interface ChallengesViewProps {
  initialChallengeId?: ChallengeId | null;
  onConsumedInitial?: () => void;
}

export function ChallengesView({ initialChallengeId = null, onConsumedInitial }: ChallengesViewProps = {}) {
  const { settings, t } = useAppSettings();
  const [selectedId, setSelectedId] = useState<ChallengeId | null>(initialChallengeId);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [logs, setLogs] = useState<ChallengeLogEntry[]>([]);

  useEffect(() => {
    if (initialChallengeId) {
      setSelectedId(initialChallengeId);
      onConsumedInitial?.();
    }
  }, [initialChallengeId, onConsumedInitial]);

  const refreshData = useCallback(async () => {
    const [allEx, allLogs] = await Promise.all([loadAllExercises(), loadChallengeLogs()]);
    setExercises(allEx);
    setLogs(allLogs);
  }, []);

  useEffect(() => {
    void refreshData();
    const unsubEx = eventBus.on('exercises:updated', () => {
      void refreshData();
    });
    const unsubLog = eventBus.on('challenge:completed', () => {
      void refreshData();
    });
    return () => {
      unsubEx();
      unsubLog();
    };
  }, [refreshData]);

  if (selectedId === 'deck-of-pain') {
    return (
      <DeckOfPainRunner
        exercises={exercises}
        onBack={() => setSelectedId(null)}
        onLogged={() => void refreshData()}
      />
    );
  }

  if (selectedId === 'greasing-groove') {
    return (
      <GreasingGrooveRunner
        exercises={exercises}
        onBack={() => setSelectedId(null)}
        onLogged={() => void refreshData()}
      />
    );
  }

  if (selectedId === 'persian-push-up') {
    return (
      <IranianPushupChallenge
        exercises={exercises}
        onBack={() => setSelectedId(null)}
        onLogged={() => void refreshData()}
      />
    );
  }

  if (selectedId) {
    return (
      <StepChallengeRunner
        challengeId={selectedId}
        exercises={exercises}
        onBack={() => setSelectedId(null)}
        onLogged={() => void refreshData()}
      />
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader title={t('challenges.title')} subtitle={t('challenges.subtitle')} />

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {CHALLENGE_CATALOG.map(({ id, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setSelectedId(id)}
            className="yal-focus group text-start rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 flex flex-col justify-between gap-4 hover:border-[var(--accent)] transition-colors cursor-pointer min-h-[148px]"
          >
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="w-10 h-10 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5" />
                </div>
                <ArrowRight className="w-4 h-4 text-[var(--text-muted)] group-hover:text-[var(--accent)] transition-colors rtl-flip" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[var(--text-primary)]">
                  {t(`challenge.${id}.title`)}
                </h2>
                <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                  {t(`challenge.${id}.desc`)}
                </p>
              </div>
            </div>

            <div className="text-xs font-medium text-[var(--text-muted)]">
              {t(`challenge.${id}.meta`)}
            </div>
          </button>
        ))}
      </div>

      {/* Recent offline history */}
      <section className="space-y-3">
        <h2 className="text-base font-semibold text-[var(--text-primary)]">
          {t('challenges.historyTitle')}
        </h2>

        {logs.length === 0 ? (
          <Card className="py-8 text-center">
            <p className="text-sm text-[var(--text-muted)]">{t('challenges.noHistory')}</p>
          </Card>
        ) : (
          <Card padding="none" className="overflow-hidden">
            {logs.slice(0, 10).map((entry, idx) => (
              <div key={entry.id}>
                {idx > 0 && <CardDivider />}
                <div className="px-5 py-3.5 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[var(--text-primary)] truncate">
                      {t(`challenge.${entry.challengeId}.title`)}
                    </div>
                    <div className="text-xs text-[var(--text-muted)] mt-0.5 flex items-center gap-2">
                      <span dir="ltr" className="font-num">
                        {localizeDigits(entry.endedAt.slice(0, 10), settings.numeralStyle)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-num">
                        {localizeDigits(entry.completedUnits, settings.numeralStyle)}/
                        {localizeDigits(entry.totalUnits, settings.numeralStyle)}
                      </span>
                    </div>
                  </div>
                  <div className="text-end shrink-0">
                    <div className="font-num text-sm font-semibold text-[var(--text-primary)]">
                      {localizeDigits(entry.totalReps, settings.numeralStyle)}{' '}
                      {t('challenges.repsUnit')}
                    </div>
                    {entry.totalElapsedMs > 0 && (
                      <div dir="ltr" className="font-num text-xs text-[var(--text-muted)]">
                        {formatClockMs(entry.totalElapsedMs, settings.numeralStyle, {
                          showTenths: true,
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </Card>
        )}
      </section>
    </div>
  );
}
