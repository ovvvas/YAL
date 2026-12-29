import { useMemo, useState } from 'react';
import { Bookmark, ChevronRight, Search, X } from 'lucide-react';
import { useAppSettings } from '../../core/context/AppSettingsContext';
import { cn } from '../../core/utils/cn';
import { localizeDigits } from '../../core/utils/format';
import {
  Button,
  Card,
  CardDivider,
  EmptyState,
  Toggle,
} from '../../shared/ui';
import { EQUIPMENT_BY_ID } from '../equipment/catalog';
import type { EquipmentId } from '../equipment/types';
import type { Exercise } from '../exercises/types';
import { WodDetailModal } from './WodDetailModal';
import { isWodCompatible, queryWods, type DurationBucket } from './wodService';
import type { Wod, WodCategoryTab, WodDifficulty, WodFormat } from './types';

const CATEGORY_TABS: readonly WodCategoryTab[] = [
  'all',
  'crossfit_verified',
  'community',
  'fun',
  'equipment_matched',
  'difficulty_tiered',
];

const DIFFICULTY_TIERS: readonly WodDifficulty[] = ['beginner', 'intermediate', 'advanced', 'rx'];
const FORMAT_OPTIONS: readonly WodFormat[] = ['for_time', 'amrap', 'emom', 'tabata', 'chipper'];
const DURATION_OPTIONS: readonly DurationBucket[] = ['all', 'short', 'medium', 'long', 'extended'];

interface WodLibraryPanelProps {
  wods: readonly Wod[];
  exercisesById: ReadonlyMap<string, Exercise>;
  ownedEquipmentIds: readonly EquipmentId[];
  favoriteIds: ReadonlySet<string>;
  onToggleFavorite: (id: string) => void;
  onStartWod: (wod: Wod) => void;
}

export function WodLibraryPanel({
  wods,
  exercisesById,
  ownedEquipmentIds,
  favoriteIds,
  onToggleFavorite,
  onStartWod,
}: WodLibraryPanelProps) {
  const { settings, t } = useAppSettings();
  const lang = settings.language;

  const [categoryTab, setCategoryTab] = useState<WodCategoryTab>('all');
  const [search, setSearch] = useState('');
  const [difficulty, setDifficulty] = useState<WodDifficulty | 'all'>('all');
  const [format, setFormat] = useState<WodFormat | 'all'>('all');
  const [durationBucket, setDurationBucket] = useState<DurationBucket>('all');
  const [compatibleOnly, setCompatibleOnly] = useState(false);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [selectedWod, setSelectedWod] = useState<Wod | null>(null);

  const ownedSet = useMemo(() => new Set<string>(ownedEquipmentIds), [ownedEquipmentIds]);

  const filtered = useMemo(
    () =>
      queryWods(wods, {
        categoryTab,
        difficulty: difficulty === 'all' ? undefined : difficulty,
        format: format === 'all' ? undefined : format,
        durationBucket,
        compatibleOnly,
        ownedEquipmentIds,
        favoritesOnly,
        favoriteIds,
        search,
      }),
    [
      wods,
      categoryTab,
      difficulty,
      format,
      durationBucket,
      compatibleOnly,
      ownedEquipmentIds,
      favoritesOnly,
      favoriteIds,
      search,
    ]
  );

  const hasFilters =
    search.trim().length > 0 ||
    difficulty !== 'all' ||
    format !== 'all' ||
    durationBucket !== 'all' ||
    compatibleOnly ||
    favoritesOnly;

  const resetFilters = () => {
    setSearch('');
    setDifficulty('all');
    setFormat('all');
    setDurationBucket('all');
    setCompatibleOnly(false);
    setFavoritesOnly(false);
  };

  const renderWodRow = (wod: Wod, idx: number) => {
    const isFav = favoriteIds.has(wod.id);
    const compatible = isWodCompatible(wod, ownedSet);
    const gearText =
      wod.equipmentNeeded.length === 0
        ? t('wod.bodyweightOnly')
        : wod.equipmentNeeded
            .map((id) => EQUIPMENT_BY_ID[id]?.name[lang] ?? id)
            .join(', ');

    return (
      <div key={wod.id}>
        {idx > 0 && <CardDivider />}
        <div className="px-5 py-4 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setSelectedWod(wod)}
            className="yal-focus flex-1 min-w-0 text-start cursor-pointer"
          >
            <h3 className="text-[15px] font-semibold text-[var(--text-primary)] truncate">
              {wod.title[lang]}
            </h3>
            <p className="mt-0.5 text-xs text-[var(--text-muted)] leading-relaxed">
              {t(`wod.fmt.${wod.format}`)} · {t(`wod.diff.${wod.difficulty}`)} ·{' '}
              <span className="font-num">
                {t('wod.minutesShort', {
                  m: localizeDigits(wod.estimatedMinutes, settings.numeralStyle),
                })}
              </span>{' '}
              · {gearText}
              {compatible && (
                <span className="text-[var(--success)] font-medium">
                  {' · '}
                  {t('common.active')}
                </span>
              )}
            </p>
          </button>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onToggleFavorite(wod.id)}
              aria-label={isFav ? t('wod.favoriteRemove') : t('wod.favoriteAdd')}
              className="yal-focus min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl text-[var(--text-muted)] hover:text-[var(--accent)] hover:bg-[var(--bg-surface-muted)] cursor-pointer"
            >
              <Bookmark
                className="w-4 h-4"
                fill={isFav ? 'var(--accent)' : 'none'}
                style={isFav ? { color: 'var(--accent)' } : undefined}
              />
            </button>
            <button
              type="button"
              onClick={() => setSelectedWod(wod)}
              aria-label={wod.title[lang]}
              className="yal-focus min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] cursor-pointer"
            >
              <ChevronRight className="w-4 h-4 rtl-flip" />
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* 5 Core WOD categories + All */}
      <div
        role="tablist"
        aria-label={t('workouts.tabWods')}
        className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1"
      >
        {CATEGORY_TABS.map((tab) => {
          const active = tab === categoryTab;
          return (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setCategoryTab(tab)}
              className={cn(
                'yal-focus min-h-[40px] px-3.5 rounded-[11px] text-sm font-medium whitespace-nowrap shrink-0 border transition-colors cursor-pointer',
                active
                  ? 'bg-[var(--accent)] text-[var(--accent-foreground)] border-transparent font-semibold'
                  : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
              )}
            >
              {t(`wod.cat.${tab}`)}
            </button>
          );
        })}
      </div>

      {/* Search & facets */}
      <Card padding="md" className="space-y-3.5">
        <div className="relative">
          <Search className="w-4 h-4 text-[var(--text-muted)] absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('wod.searchPlaceholder')}
            className="yal-focus w-full min-h-[44px] ps-10 pe-10 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label={t('exercise.clearSearch')}
              className="yal-focus min-h-[36px] min-w-[36px] absolute end-1 top-1/2 -translate-y-1/2 inline-flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Difficulty interactive selector */}
        <div className="flex flex-wrap items-center gap-1.5" role="radiogroup">
          <button
            type="button"
            role="radio"
            aria-checked={difficulty === 'all'}
            onClick={() => setDifficulty('all')}
            className={cn(
              'yal-focus min-h-[36px] px-3 rounded-[9px] text-xs font-medium border cursor-pointer',
              difficulty === 'all'
                ? 'bg-[var(--text-primary)] text-[var(--bg-surface)] border-transparent'
                : 'bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
            )}
          >
            {t('exercise.filterAll')}
          </button>
          {DIFFICULTY_TIERS.map((d) => (
            <button
              key={d}
              type="button"
              role="radio"
              aria-checked={difficulty === d}
              onClick={() => setDifficulty(d)}
              className={cn(
                'yal-focus min-h-[36px] px-3 rounded-[9px] text-xs font-medium border cursor-pointer',
                difficulty === d
                  ? 'bg-[var(--text-primary)] text-[var(--bg-surface)] border-transparent'
                  : 'bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
              )}
            >
              {t(`wod.diff.${d}`)}
            </button>
          ))}
        </div>

        {/* Format, duration & toggles */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 items-center">
          <select
            value={format}
            onChange={(e) => setFormat(e.target.value as WodFormat | 'all')}
            aria-label={t('wod.fmt.for_time')}
            className="yal-focus min-h-[40px] px-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] text-sm text-[var(--text-primary)]"
          >
            <option value="all">{t('exercise.filterAll')}</option>
            {FORMAT_OPTIONS.map((fmt) => (
              <option key={fmt} value={fmt}>
                {t(`wod.fmt.${fmt}`)}
              </option>
            ))}
          </select>

          <select
            value={durationBucket}
            onChange={(e) => setDurationBucket(e.target.value as DurationBucket)}
            aria-label={t('wod.dur.all')}
            className="yal-focus min-h-[40px] px-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] text-sm text-[var(--text-primary)]"
          >
            {DURATION_OPTIONS.map((bucket) => (
              <option key={bucket} value={bucket}>
                {t(`wod.dur.${bucket}`)}
              </option>
            ))}
          </select>

          <div className="flex items-center justify-between gap-2 px-1">
            <span className="text-xs font-medium text-[var(--text-primary)] truncate">
              {t('wod.compatibleOnly')}
            </span>
            <Toggle
              checked={compatibleOnly}
              onChange={setCompatibleOnly}
              ariaLabel={t('wod.compatibleOnly')}
            />
          </div>

          <div className="flex items-center justify-between gap-2 px-1">
            <span className="text-xs font-medium text-[var(--text-primary)] truncate">
              {t('wod.favoritesOnly')}
            </span>
            <Toggle
              checked={favoritesOnly}
              onChange={setFavoritesOnly}
              ariaLabel={t('wod.favoritesOnly')}
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-muted)] pt-1 border-t border-[var(--border-subtle)]">
          <span className="font-num">
            {t('wod.resultCount', {
              count: localizeDigits(filtered.length, settings.numeralStyle),
            })}
          </span>
          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="yal-focus text-xs font-semibold text-[var(--accent)] hover:underline cursor-pointer"
            >
              {t('wod.resetFilters')}
            </button>
          )}
        </div>
      </Card>

      {/* Results list — grouped cleanly by tier when in Difficulty-Tiered tab */}
      {filtered.length === 0 ? (
        <EmptyState
          title={t('wod.emptyTitle')}
          description={t('wod.emptyDesc')}
          actions={
            <Button variant="secondary" onClick={resetFilters}>
              {t('wod.resetFilters')}
            </Button>
          }
        />
      ) : categoryTab === 'difficulty_tiered' ? (
        <div className="space-y-5">
          {DIFFICULTY_TIERS.map((tier) => {
            const tierWods = filtered.filter((w) => w.difficulty === tier);
            if (tierWods.length === 0) return null;
            return (
              <section key={tier} className="space-y-2">
                <h2 className="text-sm font-semibold text-[var(--text-secondary)] px-1">
                  {t(`wod.diff.${tier}`)}
                </h2>
                <Card padding="none" className="overflow-hidden">
                  {tierWods.map((wod, idx) => renderWodRow(wod, idx))}
                </Card>
              </section>
            );
          })}
        </div>
      ) : (
        <Card padding="none" className="overflow-hidden">
          {filtered.map((wod, idx) => renderWodRow(wod, idx))}
        </Card>
      )}

      {/* Detail sheet */}
      <WodDetailModal
        wod={selectedWod}
        exercisesById={exercisesById}
        ownedEquipmentIds={ownedSet}
        isFavorite={selectedWod ? favoriteIds.has(selectedWod.id) : false}
        onToggleFavorite={onToggleFavorite}
        onStart={(wod) => {
          setSelectedWod(null);
          onStartWod(wod);
        }}
        onClose={() => setSelectedWod(null)}
      />
    </div>
  );
}
