import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { UserRound } from 'lucide-react';
import { apiFetch } from '@/api/client';
import { Modal } from '@/components/Modal';
import { useUIStore, type UserProfile } from '@/stores/uiStore';

interface ProfileOnboardingModalProps {
  open: boolean;
  onClose: () => void;
}

export function ProfileOnboardingModal({ open, onClose }: ProfileOnboardingModalProps) {
  const qc = useQueryClient();
  const userProfile = useUIStore((s) => s.userProfile);
  const setUserProfile = useUIStore((s) => s.setUserProfile);

  const [nickname, setNickname] = useState('');

  useEffect(() => {
    if (!open) return;
    // Start blank on first time so we ask directly instead of reading from email/username
    setNickname(userProfile.nickname || '');
  }, [open, userProfile.nickname]);

  const saveMutation = useMutation({
    mutationFn: async (payload: UserProfile) => {
      await apiFetch('/settings', {
        method: 'PUT',
        body: JSON.stringify({ user_profile: payload }),
      });
      return payload;
    },
    onSuccess: (saved) => {
      setUserProfile(saved);
      void qc.invalidateQueries({ queryKey: ['app-settings'] });
      onClose();
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanNick = nickname.trim();
    if (!cleanNick) return;
    saveMutation.mutate({
      nickname: cleanNick.slice(0, 60),
      bio: '',
      onboarded: true,
    });
  };

  const handleSkip = () => {
    saveMutation.mutate({
      nickname: userProfile.nickname.slice(0, 60),
      bio: '',
      onboarded: true,
    });
  };

  const isFirstTime = !userProfile.onboarded;

  return (
    <Modal
      open={open}
      onClose={isFirstTime ? handleSkip : onClose}
      title={isFirstTime ? 'Kenalan Dulu Yuk!' : 'Edit Nama Panggilan'}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-start gap-2.5 rounded-xl border border-[#2563EB]/25 bg-[#2563EB]/[0.06] p-3">
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#2563EB]/15 text-[#2563EB] dark:text-[#60A5FA]">
            {isFirstTime ? (
              <UserRound className="h-4 w-4" aria-hidden="true" />
            ) : (
              <UserRound className="h-4 w-4" aria-hidden="true" />
            )}
          </span>
          <p className="text-xs text-[#1F1F1F] dark:text-[#ECECEC] leading-relaxed">
            {isFirstTime
              ? 'Kamu mau dipanggil siapa di aplikasi ini? Nama panggilan bisa diubah kapan saja di Settings.'
              : 'Ubah nama panggilan yang ditampilkan di halaman Beranda.'}
          </p>
        </div>

        <div className="space-y-1">
          <label htmlFor="profile-nickname" className="block text-xs font-semibold">
            Nama Panggilan
          </label>
          <input
            id="profile-nickname"
            type="text"
            required
            autoFocus
            maxLength={60}
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            placeholder="Ketik nama panggilanmu..."
            className="w-full min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-2 text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
          />
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          {isFirstTime && (
            <button
              type="button"
              disabled={saveMutation.isPending}
              onClick={handleSkip}
              className="min-h-[40px] rounded-lg px-3 py-2 text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97]"
            >
              Lewati
            </button>
          )}
          <button
            type="submit"
            disabled={saveMutation.isPending || !nickname.trim()}
            className="min-h-[40px] rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-5 py-2 text-xs font-semibold text-white disabled:opacity-50 transition-colors"
          >
            {saveMutation.isPending ? 'Menyimpan...' : 'Simpan'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
