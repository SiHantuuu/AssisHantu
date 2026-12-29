import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Heart } from 'lucide-react';
import { apiFetch } from '@/api/client';
import { SelectField } from '@/components/FormControls';
import { formatDateID } from '@/lib/formatters';

interface PeriodDailyLog {
  id: number;
  log_date: string;
  mood: string | null;
  energy_level: number | null;
  symptoms: string;
  note: string;
}

export function PeriodDailyLogPanel() {
  const qc = useQueryClient();
  const [logDate, setLogDate] = useState(new Date().toISOString().slice(0, 10));
  const [mood, setMood] = useState('Stabil');
  const [energy, setEnergy] = useState('3');
  const [symptoms, setSymptoms] = useState('');
  const [note, setNote] = useState('');
  const [savedMsg, setSavedMsg] = useState('');

  const { data: logs = [] } = useQuery({
    queryKey: ['period-daily-logs'],
    queryFn: () => apiFetch<PeriodDailyLog[]>('/period/daily-logs?limit=10'),
  });

  const saveLog = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      apiFetch<PeriodDailyLog>('/period/daily-logs', {
        method: 'PUT',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['period-daily-logs'] });
      setSavedMsg('Log harian tersimpan.');
      setSymptoms('');
      setNote('');
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setSavedMsg('');
    saveLog.mutate({
      log_date: logDate,
      mood,
      energy_level: Number(energy) || 3,
      symptoms: symptoms.trim(),
      note: note.trim(),
    });
  };

  return (
    <section className="rounded-2xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] p-4 sm:p-5 space-y-3">
      <div className="flex items-center gap-2">
        <Heart className="h-4 w-4 text-rose-600 dark:text-rose-400" aria-hidden="true" />
        <h2 className="text-sm font-semibold">Log Harian Siklus (Mood &amp; Gejala)</h2>
      </div>

      <form onSubmit={handleSubmit} className="space-y-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input
            type="date"
            value={logDate}
            onChange={(e) => setLogDate(e.target.value)}
            className="min-h-[40px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-1.5 text-xs"
          />
          <SelectField value={mood} onChange={(e) => setMood(e.target.value)}>
            <option value="Stabil">Mood: Stabil</option>
            <option value="Senang">Mood: Senang</option>
            <option value="Lelah">Mood: Lelah</option>
            <option value="Sensitif">Mood: Sensitif</option>
            <option value="Cemas">Mood: Cemas</option>
          </SelectField>
          <SelectField value={energy} onChange={(e) => setEnergy(e.target.value)}>
            <option value="5">Energi 5/5 (Sangat fit)</option>
            <option value="4">Energi 4/5</option>
            <option value="3">Energi 3/5 (Normal)</option>
            <option value="2">Energi 2/5</option>
            <option value="1">Energi 1/5 (Lemas)</option>
          </SelectField>
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            type="text"
            value={symptoms}
            onChange={(e) => setSymptoms(e.target.value)}
            placeholder="Gejala (mis. kram ringan, pusing...)"
            className="flex-1 min-w-[180px] min-h-[40px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-1.5 text-xs"
          />
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Catatan singkat (opsional)"
            className="flex-1 min-w-[160px] min-h-[40px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-1.5 text-xs"
          />
          <button
            type="submit"
            disabled={saveLog.isPending}
            className="min-h-[40px] rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-3.5 py-1.5 text-xs font-semibold text-white"
          >
            Simpan Log
          </button>
        </div>
        {savedMsg && <p className="text-xs text-emerald-700 dark:text-emerald-400">{savedMsg}</p>}
      </form>

      {logs.length > 0 && (
        <div className="space-y-1.5 pt-2 border-t border-[#E9E9E7] dark:border-[#2F2F2F]">
          {logs.slice(0, 5).map((l) => (
            <div
              key={l.id}
              className="rounded-lg bg-[#F7F7F5] dark:bg-[#191919] px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2"
            >
              <div>
                <span className="font-semibold">{formatDateID(l.log_date)}</span>
                {l.mood && <span> • {l.mood}</span>}
                {l.energy_level && <span> • Energi {l.energy_level}/5</span>}
                {l.symptoms && (
                  <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">
                    Gejala: {l.symptoms}
                  </p>
                )}
              </div>
              {l.note && (
                <span className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97]">{l.note}</span>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
