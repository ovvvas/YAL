import { useState } from 'react';
import { Bell, Layers } from 'lucide-react';
import { useAppSettings } from '../../core/context/AppSettingsContext';
import { localizeDigits } from '../../core/utils/format';
import {
  Button,
  CardDivider,
  Modal,
  SegmentedControl,
  Slider,
  Toggle,
  useToast,
} from '../../shared/ui';

interface ComponentLibraryModalProps {
  open: boolean;
  onClose: () => void;
}

export function ComponentLibraryModal({ open, onClose }: ComponentLibraryModalProps) {
  const { settings, resolvedTheme, direction, t } = useAppSettings();
  const { showToast } = useToast();

  const [sampleMode, setSampleMode] = useState<'amrap' | 'emom' | 'tabata'>('emom');
  const [sampleToggle, setSampleToggle] = useState(true);
  const [sampleRest, setSampleRest] = useState(45);
  const [innerSheetOpen, setInnerSheetOpen] = useState(false);

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title={t('uikit.title')}
        description={t('uikit.subtitle')}
        maxWidthClass="sm:max-w-2xl"
        footer={
          <Button variant="secondary" onClick={onClose}>
            {t('common.done')}
          </Button>
        }
      >
        <div className="space-y-5">
          {/* Tokens summary */}
          <section className="space-y-2">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              {t('uikit.tokens')}
            </h3>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-muted)]">
              <span>{t(`theme.${resolvedTheme}`)}</span>
              <span aria-hidden="true">·</span>
              <span className="font-num">{settings.accentColor}</span>
              <span aria-hidden="true">·</span>
              <span>{direction.toUpperCase()}</span>
              <span aria-hidden="true">·</span>
              <span>{t(`font.${settings.fontScale}`)}</span>
            </div>
            <div className="flex items-center gap-2 pt-1">
              <span
                className="h-7 w-7 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                title="--bg-canvas"
              />
              <span
                className="h-7 w-7 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                title="--bg-surface"
              />
              <span
                className="h-7 w-7 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]"
                title="--bg-surface-muted"
              />
              <span
                className="h-7 w-7 rounded-lg bg-[var(--accent)]"
                title="--accent"
              />
              <span
                className="h-7 w-7 rounded-lg bg-[var(--text-primary)]"
                title="--text-primary"
              />
            </div>
          </section>

          <CardDivider />

          {/* Buttons */}
          <section className="space-y-2.5">
            <div>
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                {t('uikit.buttons')}
              </h3>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">{t('uikit.buttonsDesc')}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" size="md">
                {t('uikit.btnPrimary')}
              </Button>
              <Button variant="secondary" size="md">
                {t('uikit.btnSecondary')}
              </Button>
              <Button variant="ghost" size="md">
                {t('uikit.btnGhost')}
              </Button>
              <Button variant="danger" size="md">
                {t('uikit.btnDanger')}
              </Button>
            </div>
          </section>

          <CardDivider />

          {/* SegmentedControl */}
          <section className="space-y-2.5">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              {t('uikit.segmented')}
            </h3>
            <SegmentedControl
              ariaLabel={t('uikit.segmented')}
              value={sampleMode}
              onChange={setSampleMode}
              fullWidth
              options={[
                { value: 'amrap', label: t('uikit.segmentedOpt1') },
                { value: 'emom', label: t('uikit.segmentedOpt2') },
                { value: 'tabata', label: t('uikit.segmentedOpt3') },
              ]}
            />
          </section>

          <CardDivider />

          {/* Toggle & Slider */}
          <section className="space-y-3">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              {t('uikit.controls')}
            </h3>
            <div className="flex items-center justify-between gap-4">
              <span className="text-sm text-[var(--text-secondary)]">
                {t('uikit.toggleSample')}
              </span>
              <Toggle
                checked={sampleToggle}
                onChange={setSampleToggle}
                ariaLabel={t('uikit.toggleSample')}
              />
            </div>
            <div className="space-y-1">
              <span className="text-xs text-[var(--text-muted)]">{t('uikit.sliderSample')}</span>
              <Slider
                ariaLabel={t('uikit.sliderSample')}
                min={10}
                max={120}
                step={5}
                value={sampleRest}
                onChange={setSampleRest}
                valueLabel={`${localizeDigits(sampleRest, settings.numeralStyle)} ${t('common.secondsShort')}`}
              />
            </div>
          </section>

          <CardDivider />

          {/* Feedback */}
          <section className="space-y-2.5">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              {t('uikit.feedback')}
            </h3>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                iconStart={<Bell className="w-4 h-4" />}
                onClick={() => showToast(t('uikit.sampleToast'), 'info')}
              >
                {t('uikit.showToast')}
              </Button>
              <Button
                variant="secondary"
                iconStart={<Layers className="w-4 h-4" />}
                onClick={() => setInnerSheetOpen(true)}
              >
                {t('uikit.openSheet')}
              </Button>
            </div>
          </section>
        </div>
      </Modal>

      <Modal
        open={innerSheetOpen}
        onClose={() => setInnerSheetOpen(false)}
        title={t('uikit.sheetTitle')}
        maxWidthClass="sm:max-w-sm"
        footer={
          <Button variant="primary" onClick={() => setInnerSheetOpen(false)}>
            {t('common.close')}
          </Button>
        }
      >
        <p className="leading-relaxed">{t('uikit.sheetBody')}</p>
      </Modal>
    </>
  );
}
