import type { ReactNode } from 'react';
import {
  BookOpen,
  Dumbbell,
  Flame,
  LayoutGrid,
  Settings,
  Timer,
  User,
} from 'lucide-react';
import { useAppSettings } from '../../core/context/AppSettingsContext';
import type { TranslationKey } from '../../core/i18n';
import type { NavRoute } from '../../core/types';
import { cn } from '../../core/utils/cn';

interface NavItem {
  id: NavRoute;
  labelKey: TranslationKey;
  icon: typeof LayoutGrid;
}

const DESKTOP_NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', labelKey: 'nav.dashboard', icon: LayoutGrid },
  { id: 'workouts', labelKey: 'nav.workouts', icon: Dumbbell },
  { id: 'timer', labelKey: 'nav.timer', icon: Timer },
  { id: 'library', labelKey: 'nav.library', icon: BookOpen },
  { id: 'challenges', labelKey: 'nav.challenges', icon: Flame },
  { id: 'profile', labelKey: 'nav.profile', icon: User },
  { id: 'settings', labelKey: 'nav.settings', icon: Settings },
];

const MOBILE_NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', labelKey: 'nav.dashboard', icon: LayoutGrid },
  { id: 'workouts', labelKey: 'nav.workouts', icon: Dumbbell },
  { id: 'timer', labelKey: 'nav.timer', icon: Timer },
  { id: 'challenges', labelKey: 'nav.challenges', icon: Flame },
  { id: 'settings', labelKey: 'nav.settings', icon: Settings },
];

interface AppShellProps {
  activeRoute: NavRoute;
  onNavigate: (route: NavRoute) => void;
  children: ReactNode;
}

export function AppShell({ activeRoute, onNavigate, children }: AppShellProps) {
  const { settings, t, updateSettings } = useAppSettings();

  const toggleLanguage = () => {
    const nextLang = settings.language === 'fa' ? 'en' : 'fa';
    void updateSettings({
      language: nextLang,
      numeralStyle: nextLang === 'fa' ? 'fa' : 'en',
    });
  };

  return (
    <div className="min-h-dvh bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col lg:flex-row">
      {/* Desktop sidebar rail (automatically mirrors in RTL via logical properties) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[236px] lg:shrink-0 lg:sticky lg:top-0 lg:h-dvh bg-[var(--bg-surface)] border-e border-[var(--border-subtle)] px-4 py-6">
        <button
          type="button"
          onClick={() => onNavigate('dashboard')}
          className="yal-focus flex items-center gap-2.5 px-2.5 py-2 rounded-[12px] text-start cursor-pointer mb-6"
        >
          <span
            aria-hidden="true"
            className="inline-flex h-8 w-8 items-center justify-center rounded-[10px] bg-[var(--accent)] text-[var(--accent-foreground)] font-bold text-sm shrink-0"
          >
            {settings.language === 'fa' ? 'ی' : 'Y'}
          </span>
          <span className="text-lg font-bold tracking-tight text-[var(--text-primary)] whitespace-nowrap shrink-0">
            {t('brand.name')}
          </span>
        </button>

        <nav className="flex flex-col gap-1 flex-1" aria-label={t('brand.name')}>
          {DESKTOP_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = item.id === activeRoute;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'yal-focus flex items-center gap-3 min-h-[44px] px-3 rounded-[12px] text-sm font-medium whitespace-nowrap transition-colors duration-150 cursor-pointer text-start',
                  active
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]'
                )}
              >
                <Icon className="w-[18px] h-[18px] shrink-0" strokeWidth={active ? 2.2 : 1.85} />
                <span className="truncate">{t(item.labelKey)}</span>
              </button>
            );
          })}
        </nav>

        <div className="pt-4 mt-4 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2 px-1">
          <span className="text-xs text-[var(--text-muted)] truncate">
            {t('brand.alternate')}
          </span>
          <button
            type="button"
            onClick={toggleLanguage}
            className="yal-focus min-h-[36px] px-2.5 rounded-[10px] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] border border-[var(--border-subtle)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {settings.language === 'fa' ? t('lang.en') : t('lang.fa')}
          </button>
        </div>
      </aside>

      {/* Mobile compact sticky top header (52px) */}
      <header className="lg:hidden sticky top-0 z-30 h-[var(--header-mobile-height)] bg-[var(--bg-surface)]/92 backdrop-blur-md border-b border-[var(--border-subtle)] px-4 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => onNavigate('dashboard')}
          className="yal-focus inline-flex items-center gap-2 min-h-[44px] -ms-1 px-1 cursor-pointer"
        >
          <span
            aria-hidden="true"
            className="inline-flex h-7 w-7 items-center justify-center rounded-[8px] bg-[var(--accent)] text-[var(--accent-foreground)] font-bold text-xs shrink-0"
          >
            {settings.language === 'fa' ? 'ی' : 'Y'}
          </span>
          <span className="text-base font-bold tracking-tight text-[var(--text-primary)] whitespace-nowrap shrink-0">
            {t('brand.name')}
          </span>
        </button>

        <button
          type="button"
          onClick={toggleLanguage}
          className="yal-focus min-h-[36px] px-3 rounded-[10px] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] bg-[var(--bg-surface-muted)] border border-[var(--border-subtle)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {settings.language === 'fa' ? t('lang.en') : t('lang.fa')}
        </button>
      </header>

      {/* Main scrollable content area */}
      <main className="flex-1 min-w-0 px-4 pt-5 pb-[calc(var(--nav-mobile-height)+28px+env(safe-area-inset-bottom,0px))] sm:px-6 lg:px-10 lg:py-8">
        <div className="mx-auto w-full max-w-5xl">{children}</div>
      </main>

      {/* Mobile fixed bottom navigation bar (60px) */}
      <nav
        aria-label={t('brand.name')}
        className="lg:hidden fixed inset-x-0 bottom-0 z-40 bg-[var(--bg-surface)]/95 backdrop-blur-md border-t border-[var(--border-subtle)] pb-safe"
      >
        <div className="grid grid-cols-5 h-[var(--nav-mobile-height)]">
          {MOBILE_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.id === activeRoute || (item.id === 'workouts' && activeRoute === 'library');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'yal-focus flex flex-col items-center justify-center gap-0.5 min-h-[44px] px-1 transition-colors duration-150 cursor-pointer',
                  active ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
                )}
              >
                <Icon className="w-[20px] h-[20px] shrink-0" strokeWidth={active ? 2.3 : 1.75} />
                <span
                  className={cn(
                    'text-[10.5px] leading-tight whitespace-nowrap truncate max-w-full',
                    active ? 'font-semibold' : 'font-medium'
                  )}
                >
                  {t(item.labelKey)}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
