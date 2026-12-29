import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Trash2, Users } from 'lucide-react';
import { apiFetch } from '@/api/client';
import { SelectField } from '@/components/FormControls';
import { ConfirmModal } from '@/components/Modal';

export type ShareSectionKey =
  | 'do_dont'
  | 'love_map'
  | 'dates'
  | 'date_ideas'
  | 'wedding_budget'
  | 'wedding_tasks'
  | 'pregnancy';

interface SharedSectionConfig {
  section: ShareSectionKey;
  permission: 'view' | 'edit';
}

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
  shared_sections?: SharedSectionConfig[];
}

const SHARE_SECTION_META: Array<{
  key: ShareSectionKey;
  label: string;
  description: string;
  viewOnly?: boolean;
}> = [
  { key: 'do_dont', label: "Do & Don't", description: 'Hal yang disukai dan tidak disukai' },
  { key: 'love_map', label: 'Hal Penting tentang Dia', description: 'Ukuran, favorit, alergi, keluarga' },
  { key: 'dates', label: 'Tanggal Spesial', description: 'Anniversary dan ulang tahun penting' },
  { key: 'date_ideas', label: 'Ide Kencan', description: 'Daftar rencana kencan dan estimasi biaya' },
  { key: 'wedding_budget', label: 'Budget Nikah', description: 'Pos anggaran, estimasi, dan pembayaran' },
  { key: 'wedding_tasks', label: 'Checklist Nikah', description: 'Linimasa tugas persiapan nikah' },
  {
    key: 'pregnancy',
    label: 'Kalkulator & Info Hamil',
    description: 'Data kesehatan, hanya izin lihat',
    viewOnly: true,
  },
];

export function SharedSpacesPanel() {
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [inviteSpaceId, setInviteSpaceId] = useState<number | null>(null);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'editor' | 'viewer'>('editor');

  const [configSpaceId, setConfigSpaceId] = useState<number | null>(null);
  const [draftSections, setDraftSections] = useState<Record<ShareSectionKey, 'view' | 'edit' | null>>({
    do_dont: null,
    love_map: null,
    dates: null,
    date_ideas: null,
    wedding_budget: null,
    wedding_tasks: null,
    pregnancy: null,
  });

  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [confirmDelete, setConfirmDelete] = useState<{
    mode: 'single' | 'bulk';
    id?: number;
    label: string;
  } | null>(null);

  const [msg, setMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');

  const { data: spaces = [] } = useQuery({
    queryKey: ['shared-spaces'],
    queryFn: () => apiFetch<SharedSpace[]>('/shared-spaces'),
  });

  const ownedSpaces = spaces.filter((s) => s.role === 'owner');
  const allOwnedSelected =
    ownedSpaces.length > 0 && ownedSpaces.every((s) => selectedIds.includes(s.id));

  const createSpace = useMutation({
    mutationFn: (spaceName: string) =>
      apiFetch<SharedSpace>('/shared-spaces', {
        method: 'POST',
        body: JSON.stringify({ name: spaceName }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['shared-spaces'] });
      setName('');
      setErrMsg('');
      setMsg('Ruang bersama berhasil dibuat. Pilih bagian yang ingin dibagikan.');
    },
    onError: (err) => setErrMsg(err instanceof Error ? err.message : 'Gagal membuat ruang.'),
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
      setErrMsg('');
      setMsg('Undangan anggota berhasil ditambahkan.');
    },
    onError: (err) => setErrMsg(err instanceof Error ? err.message : 'Gagal mengundang anggota.'),
  });

  const saveSections = useMutation({
    mutationFn: (payload: { spaceId: number; sections: SharedSectionConfig[] }) =>
      apiFetch(`/shared-spaces/${payload.spaceId}/sections`, {
        method: 'PUT',
        body: JSON.stringify({ sections: payload.sections }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['shared-spaces'] });
      setConfigSpaceId(null);
      setErrMsg('');
      setMsg('Pilihan bagian yang dibagikan berhasil disimpan.');
    },
    onError: (err) => setErrMsg(err instanceof Error ? err.message : 'Gagal menyimpan pilihan.'),
  });

  const deleteSingle = useMutation({
    mutationFn: (spaceId: number) =>
      apiFetch(`/shared-spaces/${spaceId}`, { method: 'DELETE' }),
    onSuccess: (_data, spaceId) => {
      void qc.invalidateQueries({ queryKey: ['shared-spaces'] });
      setSelectedIds((prev) => prev.filter((id) => id !== spaceId));
      setErrMsg('');
      setMsg('Ruang bersama berhasil dihapus.');
    },
    onError: (err) => setErrMsg(err instanceof Error ? err.message : 'Gagal menghapus ruang.'),
  });

  const deleteBulk = useMutation({
    mutationFn: (ids: number[]) =>
      apiFetch<{ deleted_count: number }>('/shared-spaces/bulk-delete', {
        method: 'POST',
        body: JSON.stringify({ ids }),
      }),
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: ['shared-spaces'] });
      setSelectedIds([]);
      setErrMsg('');
      setMsg(`Berhasil menghapus ${res.deleted_count} ruang bersama.`);
    },
    onError: (err) => setErrMsg(err instanceof Error ? err.message : 'Gagal menghapus massal.'),
  });

  const openSectionPicker = (sp: SharedSpace) => {
    if (configSpaceId === sp.id) {
      setConfigSpaceId(null);
      return;
    }
    const next: Record<ShareSectionKey, 'view' | 'edit' | null> = {
      do_dont: null,
      love_map: null,
      dates: null,
      date_ideas: null,
      wedding_budget: null,
      wedding_tasks: null,
      pregnancy: null,
    };
    for (const item of sp.shared_sections ?? []) {
      next[item.section] = item.section === 'pregnancy' ? 'view' : item.permission;
    }
    setDraftSections(next);
    setConfigSpaceId(sp.id);
    setInviteSpaceId(null);
  };

  const toggleSection = (key: ShareSectionKey, viewOnly?: boolean) => {
    setDraftSections((prev) => ({
      ...prev,
      [key]: prev[key] ? null : viewOnly ? 'view' : 'edit',
    }));
  };

  const handleSaveSections = (spaceId: number) => {
    const sections: SharedSectionConfig[] = [];
    for (const meta of SHARE_SECTION_META) {
      const perm = draftSections[meta.key];
      if (perm) {
        sections.push({
          section: meta.key,
          permission: meta.viewOnly ? 'view' : perm,
        });
      }
    }
    saveSections.mutate({ spaceId, sections });
  };

  const toggleSelectId = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const toggleSelectAllOwned = () => {
    if (allOwnedSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(ownedSpaces.map((s) => s.id));
    }
  };

  const handleCreate = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setMsg('');
    setErrMsg('');
    createSpace.mutate(name.trim());
  };

  return (
    <div className="space-y-4">
      <form onSubmit={handleCreate} className="flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Nama ruang (mis. Berbagi dengan Pasangan)..."
          className="flex-1 min-w-0 min-h-[42px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-2 text-sm"
        />
        <button
          type="submit"
          disabled={createSpace.isPending}
          className="min-h-[42px] shrink-0 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white transition-colors"
        >
          Buat Ruang Bersama
        </button>
      </form>

      {ownedSpaces.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] px-3 py-2">
          <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={allOwnedSelected}
              onChange={toggleSelectAllOwned}
              className="h-4 w-4 rounded border-[#D4D4D0]"
            />
            Pilih semua ruang ({ownedSpaces.length})
          </label>
          {selectedIds.length > 0 && (
            <button
              type="button"
              onClick={() =>
                setConfirmDelete({
                  mode: 'bulk',
                  label: `${selectedIds.length} ruang bersama`,
                })
              }
              className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Hapus Terpilih ({selectedIds.length})
            </button>
          )}
        </div>
      )}

      {spaces.length === 0 ? (
        <p className="text-xs text-[#5C5C57] dark:text-[#9B9B97]">
          Semua catatan awalnya pribadi. Buat ruang bersama kalau kamu ingin memilih bagian mana saja yang dibagikan ke pasangan.
        </p>
      ) : (
        <div className="space-y-3">
          {spaces.map((sp) => {
            const sharedCount = (sp.shared_sections ?? []).length;
            const isOwner = sp.role === 'owner';
            return (
              <div
                key={sp.id}
                className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] p-3.5 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0">
                    {isOwner && (
                      <input
                        type="checkbox"
                        aria-label={`Pilih ${sp.name}`}
                        checked={selectedIds.includes(sp.id)}
                        onChange={() => toggleSelectId(sp.id)}
                        className="mt-1 h-4 w-4 rounded border-[#D4D4D0] shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-semibold flex items-center gap-1.5">
                        <Users className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#60A5FA]" aria-hidden="true" />
                        <span className="truncate">{sp.name}</span>
                      </p>
                      <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">
                        {sp.members.length} anggota • {sharedCount} bagian dibagikan • Peran: {sp.role}
                      </p>
                    </div>
                  </div>

                  {isOwner && (
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => openSectionPicker(sp)}
                        className="min-h-[34px] rounded-md border border-emerald-700/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400"
                      >
                        Pilih yang Di-share
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setInviteSpaceId(inviteSpaceId === sp.id ? null : sp.id);
                          setConfigSpaceId(null);
                        }}
                        className="min-h-[34px] rounded-md border border-[#2563EB]/40 px-2.5 py-1 text-[11px] font-semibold text-[#2563EB] dark:text-[#60A5FA]"
                      >
                        Undang Email
                      </button>
                      <button
                        type="button"
                        aria-label={`Hapus ${sp.name}`}
                        onClick={() =>
                          setConfirmDelete({ mode: 'single', id: sp.id, label: sp.name })
                        }
                        className="min-h-[34px] rounded-md border border-rose-600/30 px-2 py-1 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Current shared badges */}
                {(sp.shared_sections ?? []).length > 0 && configSpaceId !== sp.id && (
                  <div className="flex flex-wrap gap-1.5">
                    {(sp.shared_sections ?? []).map((sec) => {
                      const meta = SHARE_SECTION_META.find((m) => m.key === sec.section);
                      return (
                        <span
                          key={sec.section}
                          className="inline-flex items-center gap-1 rounded-md border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#252525] px-2 py-0.5 text-[11px]"
                        >
                          <Check className="h-3 w-3 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                          {meta?.label ?? sec.section} ({sec.permission === 'edit' ? 'Edit' : 'Lihat'})
                        </span>
                      );
                    })}
                  </div>
                )}

                {/* Selective Section Checkboxes */}
                {configSpaceId === sp.id && (
                  <div className="pt-2.5 border-t border-[#E9E9E7] dark:border-[#2F2F2F] space-y-2.5">
                    <p className="text-xs font-semibold">
                      Centang bagian yang boleh dilihat / diedit anggota ruang ini:
                    </p>
                    <div className="space-y-2">
                      {SHARE_SECTION_META.map((meta) => {
                        const checked = draftSections[meta.key] !== null;
                        return (
                          <div
                            key={meta.key}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] px-3 py-2"
                          >
                            <label className="flex items-start gap-2.5 min-w-0 flex-1 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleSection(meta.key, meta.viewOnly)}
                                className="mt-0.5 h-4 w-4 rounded border-[#D4D4D0] shrink-0"
                              />
                              <span className="min-w-0">
                                <span className="block text-xs font-semibold">{meta.label}</span>
                                <span className="block text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">
                                  {meta.description}
                                </span>
                              </span>
                            </label>
                            {checked && !meta.viewOnly && (
                              <SelectField
                                wrapperClassName="w-28"
                                value={draftSections[meta.key] ?? 'view'}
                                onChange={(e) =>
                                  setDraftSections((prev) => ({
                                    ...prev,
                                    [meta.key]: e.target.value as 'view' | 'edit',
                                  }))
                                }
                              >
                                <option value="view">Lihat saja</option>
                                <option value="edit">Boleh edit</option>
                              </SelectField>
                            )}
                            {checked && meta.viewOnly && (
                              <span className="text-[11px] font-medium text-[#5C5C57] dark:text-[#9B9B97]">
                                Lihat saja
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={saveSections.isPending}
                        onClick={() => handleSaveSections(sp.id)}
                        className="min-h-[38px] rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-4 py-1.5 text-xs font-semibold text-white"
                      >
                        {saveSections.isPending ? 'Menyimpan...' : 'Simpan Pilihan'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfigSpaceId(null)}
                        className="min-h-[38px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] px-3 py-1.5 text-xs font-medium"
                      >
                        Batal
                      </button>
                    </div>
                  </div>
                )}

                {/* Invite Email Form */}
                {inviteSpaceId === sp.id && (
                  <div className="flex flex-wrap gap-2 pt-2.5 border-t border-[#E9E9E7] dark:border-[#2F2F2F]">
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
                        invite.mutate({
                          spaceId: sp.id,
                          email: inviteEmail.trim(),
                          role: inviteRole,
                        })
                      }
                      className="min-h-[38px] rounded-lg bg-[#2563EB] text-white px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
                    >
                      Kirim
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {msg && <p role="status" className="text-xs font-medium text-emerald-700 dark:text-emerald-400">{msg}</p>}
      {errMsg && <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">{errMsg}</p>}

      <ConfirmModal
        open={confirmDelete !== null}
        onClose={() => setConfirmDelete(null)}
        title={confirmDelete?.mode === 'bulk' ? 'Hapus Massal Ruang Bersama' : 'Hapus Ruang Bersama'}
        message={
          confirmDelete
            ? `Yakin ingin menghapus ${confirmDelete.label}? Anggota tidak akan lagi memiliki akses.`
            : ''
        }
        loading={deleteSingle.isPending || deleteBulk.isPending}
        onConfirm={async () => {
          if (!confirmDelete) return;
          if (confirmDelete.mode === 'single' && confirmDelete.id) {
            await deleteSingle.mutateAsync(confirmDelete.id);
          } else if (confirmDelete.mode === 'bulk' && selectedIds.length > 0) {
            await deleteBulk.mutateAsync(selectedIds);
          }
          setConfirmDelete(null);
        }}
      />
    </div>
  );
}
