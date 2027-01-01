import { useState } from 'react';
import { ChevronDown, ChevronUp, Megaphone } from 'lucide-react';
import { Modal } from '@/components/Modal';
import { APP_VERSION, CHANGELOG_ENTRIES, markUpdateSeen } from '@/lib/changelog';
import { useT } from '@/lib/i18n';

interface WhatsNewModalProps {
  open: boolean;
  onClose: () => void;
}

export function WhatsNewModal({ open, onClose }: WhatsNewModalProps) {
  const [showOlder, setShowOlder] = useState(false);
  const { t } = useT();

  const handleDismiss = () => {
    markUpdateSeen();
    setShowOlder(false);
    onClose();
  };

  const latest = CHANGELOG_ENTRIES[0];
  const older = CHANGELOG_ENTRIES.slice(1);
  const visibleEntries = showOlder ? CHANGELOG_ENTRIES : latest ? [latest] : [];

  return (
    <Modal open={open} onClose={handleDismiss} title={`${t('whatsNew.title')} (v${APP_VERSION})`}>
      <div className="space-y-4 max-h-[70vh] overflow-y-auto pr-1">
        {visibleEntries.map((entry) => (
          <div key={entry.version} className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#2563EB]/10 text-[#2563EB] dark:text-[#60A5FA]">
                <Megaphone className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-semibold">{entry.title}</p>
                <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">
                  Versi {entry.version} • {entry.date}
                </p>
              </div>
            </div>
            <ul className="list-disc pl-5 space-y-1.5 text-xs text-[#1F1F1F] dark:text-[#ECECEC] leading-relaxed">
              {entry.highlights.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        ))}

        {older.length > 0 && (
          <button
            type="button"
            onClick={() => setShowOlder((v) => !v)}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97] hover:text-[#2563EB] dark:hover:text-[#60A5FA]"
          >
            {showOlder ? (
              <>
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                {t('whatsNew.hideOlder')}
              </>
            ) : (
              <>
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                {t('whatsNew.showOlder')} ({older.length})
              </>
            )}
          </button>
        )}

        <div className="pt-2 flex justify-end">
          <button
            type="button"
            onClick={handleDismiss}
            className="min-h-[42px] w-full sm:w-auto rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-5 py-2 text-sm font-semibold text-white transition-colors"
          >
            {t('whatsNew.understood')}
          </button>
        </div>
      </div>
    </Modal>
  );
}
