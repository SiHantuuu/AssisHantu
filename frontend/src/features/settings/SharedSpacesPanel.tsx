import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/api/client';
import { SelectField } from '@/components/FormControls';
import { formatDateID } from '@/lib/formatters';

interface SharedSpaceMember {
  id: number;
  username: string;
  email: string | null;
  display_name: string | null;
  role: 'owner' | 'editor' | 'viewer';
}

interface SharedSpace {
  id: number;
  owner_id: number;
  name: string;
  description: string;
  role: 'owner' | 'editor' | 'viewer';
  members: SharedSpaceMember[];
}

export function SharedSpacesPanel() {
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [inviteSpaceId, setInviteSpaceId] = useState<number | null>(null);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'editor' | 'viewer'>('editor');
  const [msg, setMsg] = useState('');

  const { data: spaces = [] } = useQuery({
    queryKey: ['shared-spaces'],
    queryFn: () => apiFetch<SharedSpace[]>('/shared-spaces'),
  });

  const createSpace = useMutation({
    mutationFn: (spaceName: string) =>
      apiFetch<SharedSpace>('/shared-spaces', {
        method: 'POST',
        body: JSON.stringify({ name: spaceName }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['shared-spaces'] });
      setName('');
      setMsg('Ruang bersama berhasil dibuat.');
    },
  });

  const invite = useMutation({
    mutationFn: (payload: { spaceId: number; email: string; role: 'editor' | 'viewer' }) =>
      apiFetch(`/shared-spaces/${payload.spaceId}/invite`, {
        method: 'POST',
        body: JSON.stringify({ email: payload.email, role: payload.role }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['shared-spaces'] });
      setInviteEmail('');
      setInviteSpaceId(null);
      setMsg('Undangan anggota berhasil ditambahkan.');
    },
    onError: (err) => setMsg(err instanceof Error ? err.message : 'Gagal mengundang anggota.'),
  });

  const handleCreate = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setMsg('');
    createSpace.mutate(name.trim());
  };

  return (
    <div className="space-y-3">
      <form onSubmit={handleCreate} className="flex gap-2">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Nama ruang (mis. Keuangan Keluarga)..."
          className="flex-1 min-w-0 min-h-[40px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-1.5 text-sm"
        />
        <button
          type="submit"
          disabled={createSpace.isPending}
          className="min-h-[40px] shrink-0 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-3.5 py-1.5 text-xs font-semibold text-white"
        >
          Buat Ruang
        </button>
      </form>

      {spaces.length === 0 ? (
        <p className="text-xs text-[#5C5C57] dark:text-[#9B9B97]">
          Belum ada ruang bersama. Buat ruang untuk mengundang pasangan atau keluarga via email terdaftar.
        </p>
      ) : (
        <div className="space-y-2">
          {spaces.map((sp) => (
            <div
              key={sp.id}
              className="rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] p-3 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold">{sp.name}</p>
                  <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">
                    {sp.members.length} anggota • Peran Anda: {sp.role}
                  </p>
                </div>
                {sp.role === 'owner' && (
                  <button
                    type="button"
                    onClick={() => setInviteSpaceId(inviteSpaceId === sp.id ? null : sp.id)}
                    className="min-h-[34px] rounded-md border border-[#2563EB]/40 px-2.5 py-1 text-[11px] font-semibold text-[#2563EB] dark:text-[#60A5FA]"
                  >
                    Undang Email
                  </button>
                )}
              </div>

              {inviteSpaceId === sp.id && (
                <div className="flex flex-wrap gap-2 pt-2 border-t border-[#E9E9E7] dark:border-[#2F2F2F]">
                  <input
                    type="email"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="email@gmail.com"
                    className="flex-1 min-w-[160px] min-h-[38px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#202020] px-2.5 py-1.5 text-xs"
                  />
                  <SelectField
                    wrapperClassName="w-28"
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value as 'editor' | 'viewer')}
                  >
                    <option value="editor">Editor</option>
                    <option value="viewer">Viewer</option>
                  </SelectField>
                  <button
                    type="button"
                    disabled={invite.isPending || !inviteEmail.trim()}
                    onClick={() =>
                      invite.mutate({ spaceId: sp.id, email: inviteEmail.trim(), role: inviteRole })
                    }
                    className="min-h-[38px] rounded-lg bg-[#2563EB] text-white px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
                  >
                    Kirim
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {msg && <p className="text-xs text-emerald-700 dark:text-emerald-400">{msg}</p>}
      <p className="sr-only">{formatDateID(new Date().toISOString())}</p>
    </div>
  );
}
