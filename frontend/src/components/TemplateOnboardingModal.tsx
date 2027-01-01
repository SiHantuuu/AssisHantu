import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Check, LayoutGrid } from 'lucide-react';
import { apiFetch } from '@/api/client';
import { Modal } from '@/components/Modal';
import { APP_TEMPLATES, getAppTemplateConfig } from '@/lib/appTemplates';
import { useT } from '@/lib/i18n';
import { useUIStore, type AppTemplateId, type FeatureFlags } from '@/stores/uiStore';

interface TemplateOnboardingModalProps {
  open: boolean;
  onClose: () => void;
}

export function TemplateOnboardingModal({ open, onClose }: TemplateOnboardingModalProps) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const currentTemplate = useUIStore((s) => s.appTemplate);
  const setAppTemplate = useUIStore((s) => s.setAppTemplate);
  const setFeatureFlags = useUIStore((s) => s.setFeatureFlags);
  const setFabActions = useUIStore((s) => s.setFabActions);
  const { t } = useT();

  const [selectedId, setSelectedId] = useState<AppTemplateId>(currentTemplate);

  useEffect(() => {
    if (open) {
      setSelectedId(currentTemplate);
    }
  }, [open, currentTemplate]);

  const applyMutation = useMutation({
    mutationFn: async (tplId: AppTemplateId) => {
      const cfg = getAppTemplateConfig(tplId);
      setAppTemplate(cfg.id, true);
      setFeatureFlags(cfg.featureFlags);
      setFabActions(cfg.recommendedFabActions);

      await apiFetch<{ app_template?: { id: AppTemplateId; onboarded: boolean }; feature_flags?: Partial<FeatureFlags> }>(
        '/settings',
        {
          method: 'PUT',
          body: JSON.stringify({
            app_template: { id: cfg.id, onboarded: true },
            feature_flags: cfg.featureFlags,
          }),
        },
      );
      return cfg;
    },
    onSuccess: (cfg) => {
      void qc.invalidateQueries({ queryKey: ['app-settings'] });
      onClose();
      navigate(cfg.defaultRoute, { replace: true });
      if (!useUIStore.getState().tourCompleted) {
        window.setTimeout(() => useUIStore.getState().startTour(), 350);
      }
    },
    onError: () => {
      onClose();
    },
  });

  const handleSkip = () => {
    applyMutation.mutate('all_in_one');
  };

  const handleApply = () => {
    applyMutation.mutate(selectedId);
  };

  return (
    <Modal
      open={open}
      onClose={handleSkip}
      title={t('template.title')}
      maxWidthClass="md:max-w-xl"
    >
      <div className="space-y-4">
        <div className="flex items-start gap-2.5 rounded-xl border border-[#2563EB]/25 dark:border-[#60A5FA]/25 bg-[#2563EB]/5 p-3">
          <LayoutGrid className="h-4 w-4 text-[#2563EB] dark:text-[#60A5FA] shrink-0 mt-0.5" aria-hidden="true" />
          <p className="text-xs text-[#1F1F1F] dark:text-[#ECECEC] leading-relaxed">
            Menu navigasi bawah, sidebar, dan fitur akan langsung menyesuaikan fokus yang Anda
            pilih. Anda bisa ganti template atau atur fitur manual kapan saja di{' '}
            <strong>Settings</strong> tanpa kehilangan data.
          </p>
        </div>

        <div className="space-y-2.5">
          {APP_TEMPLATES.map((tpl) => {
            const Icon = tpl.icon;
            const isSelected = selectedId === tpl.id;
            return (
              <button
                key={tpl.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setSelectedId(tpl.id)}
                className={`w-full text-left rounded-xl border p-3.5 transition-colors ${
                  isSelected
                    ? 'border-[#2563EB] dark:border-[#60A5FA] bg-[#2563EB]/[0.06] dark:bg-[#2563EB]/15'
                    : 'border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] hover:border-[#D4D4D0] dark:hover:border-[#404040]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <span
                      className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
                        isSelected
                          ? 'bg-[#2563EB] border-[#2563EB] text-white'
                          : 'bg-[#FFFFFF] dark:bg-[#202020] border-[#E9E9E7] dark:border-[#2F2F2F] text-[#2563EB] dark:text-[#60A5FA]'
                      }`}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#1F1F1F] dark:text-[#ECECEC]">
                        {tpl.name}
                      </p>
                      <p className="text-xs text-[#5C5C57] dark:text-[#9B9B97] mt-0.5 leading-relaxed">
                        {tpl.tagline}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1">
                        {tpl.navPreview.map((tabLabel) => (
                          <span
                            key={tabLabel}
                            className="inline-flex items-center rounded-md border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] px-2 py-0.5 text-[11px] font-medium text-[#5C5C57] dark:text-[#9B9B97]"
                          >
                            {tabLabel}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  <span
                    aria-hidden="true"
                    className={`mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                      isSelected
                        ? 'border-[#2563EB] bg-[#2563EB] text-white'
                        : 'border-[#D4D4D0] dark:border-[#404040]'
                    }`}
                  >
                    {isSelected && <Check className="h-3 w-3" />}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2 pt-2 border-t border-[#E9E9E7] dark:border-[#2F2F2F]">
          <button
            type="button"
            disabled={applyMutation.isPending}
            onClick={handleSkip}
            className="min-h-[44px] sm:min-h-[40px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] px-4 py-2 text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97] hover:bg-[#F7F7F5] dark:hover:bg-[#2A2A2A] disabled:opacity-50 transition-colors"
          >
            Lewati (Pakai Lengkap)
          </button>
          <button
            type="button"
            disabled={applyMutation.isPending}
            onClick={handleApply}
            className="min-h-[44px] sm:min-h-[40px] rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-5 py-2 text-xs font-semibold text-white disabled:opacity-50 transition-colors"
          >
            {applyMutation.isPending ? 'Menerapkan...' : 'Terapkan Template Ini'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
