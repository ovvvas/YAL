import { useState } from 'react';
import { Download } from 'lucide-react';
import { useAppSettings } from '../../../core/context/AppSettingsContext';
import { Button, Modal } from '../../../shared/ui';
import { usePWAInstall } from '../usePWAInstall';

export function PWAInstallButton() {
  const { t } = useAppSettings();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [iosGuideOpen, setIosGuideOpen] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <div className="px-5 py-4 flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm font-medium text-[var(--text-primary)]">{t('pwa.installBtn')}</p>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">{t('pwa.installDesc')}</p>
        </div>
        <Button
          variant="primary"
          size="sm"
          iconStart={<Download className="w-4 h-4" />}
          onClick={() => void install()}
        >
          {t('pwa.installBtn')}
        </Button>
      </div>
    );
  }

  if (isIOS) {
    return (
      <>
        <div className="px-5 py-4 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-sm font-medium text-[var(--text-primary)]">{t('pwa.iosBtn')}</p>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">{t('pwa.installDesc')}</p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            iconStart={<Download className="w-4 h-4" />}
            onClick={() => setIosGuideOpen(true)}
          >
            {t('pwa.iosBtn')}
          </Button>
        </div>
        <Modal
          open={iosGuideOpen}
          onClose={() => setIosGuideOpen(false)}
          title={t('pwa.iosTitle')}
          maxWidthClass="sm:max-w-sm"
          footer={
            <Button variant="primary" onClick={() => setIosGuideOpen(false)}>
              {t('common.close')}
            </Button>
          }
        >
          <div className="space-y-2 text-sm text-[var(--text-secondary)]">
            <p>{t('pwa.iosBody1')}</p>
            <p>{t('pwa.iosBody2')}</p>
          </div>
        </Modal>
      </>
    );
  }

  return null;
}
