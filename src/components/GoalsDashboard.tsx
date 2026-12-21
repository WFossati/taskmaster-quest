import { Link } from "@tanstack/react-router";
import { BookOpen, Check, ChevronDown, ChevronUp, Edit3, Flag, Plus, Save, Target, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import {
  GOAL_AREAS,
  TRACKING_MODES,
  areaStyle,
  computeProgress,
  createEntry,
  createGoal,
  deleteEntry,
  deleteGoal,
  ensureTemplateGoals,
  fetchEntries,
  fetchFinishedBookDates,
  fetchGoalYears,
  fetchGoals,
  formatGoalValue,
  updateGoal,
  yearElapsed,
  type AnnualGoal,
  type GoalEntry,
  type GoalInput,
  type GoalProgress,
  type TrackingMode,
} from "@/lib/annual-goals-data";

const inputCls =
  "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-slate-400 focus:ring-2 focus:ring-slate-200";

const MONTHS = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

const STATUS_LABEL: Record<GoalProgress["status"], { label: string; cls: string }> = {
  concluida: { label: "Concluída 🎉", cls: "bg-emerald-100 text-emerald-700" },
  "no-ritmo": { label: "No ritmo", cls: "bg-sky-100 text-sky-700" },
  atras: { label: "Atrás do ritmo", cls: "bg-amber-100 text-amber-700" },
  "nao-comecou": { label: "Começa em janeiro", cls: "bg-slate-100 text-slate-600" },
  perdida: { label: "Teve reprovação", cls: "bg-rose-100 text-rose-700" },
  encerrada: { label: "Ano encerrado", cls: "bg-slate-100 text-slate-600" },
};

function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function defaultYear() {
  return Math.max(new Date().getFullYear(), 2027);
}

function emptyGoal(year: number): GoalInput {
  return {
    year,
    area: "Pessoal",
    title: "",
    description: "",
    trackingMode: "sum",
    unit: "",
    startValue: 0,
    targetValue: 1,
    sortOrder: 100,
  };
}

export function GoalsDashboard({ userId }: { userId: string }) {
  const [year, setYear] = useState(defaultYear);
  const [years, setYears] = useState<number[]>([]);
  const [goals, setGoals] = useState<AnnualGoal[]>([]);
  const [entries, setEntries] = useState<GoalEntry[]>([]);
  const [bookDates, setBookDates] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [goalForm, setGoalForm] = useState<GoalInput | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      let list = await fetchGoals(year);
      if (!list.length && year === 2027) {
        await ensureTemplateGoals(userId, year);
        list = await fetchGoals(year);
      }
      const [allEntries, books, allYears] = await Promise.all([
        fetchEntries(list.map((g) => g.id)),
        fetchFinishedBookDates(year),
        fetchGoalYears(),
      ]);
      setGoals(list);
      setEntries(allEntries);
      setBookDates(books);
      setYears(allYears);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível carregar suas metas.");
    } finally {
      setLoading(false);
    }
  }, [userId, year]);

  useEffect(() => {
    setLoading(true);
    void load();
  }, [load]);

  const yearOptions = useMemo(() => {
    const set = new Set<number>([...years, 2027, new Date().getFullYear(), year]);
    return [...set].sort((a, b) => a - b);
  }, [years, year]);

  const progressById = useMemo(() => {
    const map = new Map<string, GoalProgress>();
    goals.forEach((goal) => map.set(goal.id, computeProgress(goal, entries.filter((e) => e.goalId === goal.id), bookDates)));
    return map;
  }, [goals, entries, bookDates]);

  const done = goals.filter((g) => progressById.get(g.id)?.status === "concluida").length;
  const avg = goals.length ? Math.round(goals.reduce((s, g) => s + (progressById.get(g.id)?.percent ?? 0), 0) / goals.length) : 0;
  const elapsedPct = Math.round(yearElapsed(year) * 100);

  function openNewGoal() {
    setEditingId(null);
    setGoalForm(emptyGoal(year));
  }

  function openEditGoal(goal: AnnualGoal) {
    setEditingId(goal.id);
    setGoalForm({
      year: goal.year,
      area: goal.area,
      title: goal.title,
      description: goal.description,
      trackingMode: goal.trackingMode,
      unit: goal.unit,
      startValue: goal.startValue,
      targetValue: goal.targetValue,
      sortOrder: goal.sortOrder,
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function saveGoal() {
    if (!goalForm || saving) return;
    if (!goalForm.title.trim()) return setError("Dê um nome para a meta.");
    if (!(goalForm.targetValue > 0)) return setError("O alvo precisa ser maior que zero.");
    setSaving(true);
    setError(null);
    try {
      if (editingId) {
        const updated = await updateGoal(editingId, goalForm);
        setGoals((cur) => cur.map((g) => (g.id === updated.id ? updated : g)));
      } else {
        const created = await createGoal(userId, goalForm);
        setGoals((cur) => [...cur, created].sort((a, b) => a.sortOrder - b.sortOrder));
      }
      setGoalForm(null);
      setEditingId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível salvar a meta.");
    } finally {
      setSaving(false);
    }
  }

  async function removeGoal(goal: AnnualGoal) {
    if (!window.confirm(`Excluir a meta “${goal.title}” e todos os registros dela? Isso não pode ser desfeito.`)) return;
    try {
      await deleteGoal(goal.id);
      setGoals((cur) => cur.filter((g) => g.id !== goal.id));
      setEntries((cur) => cur.filter((e) => e.goalId !== goal.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível excluir a meta.");
    }
  }

  async function addEntry(goal: AnnualGoal, entryDate: string, value: number, note: string) {
    setError(null);
    try {
      const created = await createEntry(userId, { goalId: goal.id, entryDate, value, note });
      setEntries((cur) => [...cur, created].sort((a, b) => a.entryDate.localeCompare(b.entryDate)));
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível registrar a evolução.");
      return false;
    }
  }

  async function removeEntry(entry: GoalEntry) {
    if (!window.confirm("Excluir este registro?")) return;
    try {
      await deleteEntry(entry.id);
      setEntries((cur) => cur.filter((e) => e.id !== entry.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível excluir o registro.");
    }
  }

  return (
    <section className="space-y-6">
      <div className="flex flex-col gap-4 rounded-3xl bg-slate-950 p-6 text-white shadow-sm sm:p-8 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-slate-400">Metas anuais</p>
          <h2 className="mt-2 text-3xl font-black">Minhas metas de {year}</h2>
          <p className="mt-2 max-w-xl text-sm text-slate-300">
            Registre a evolução sempre que algo andar. O painel compara seu progresso com o quanto do ano já passou.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Ano"
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="rounded-xl border border-white/10 bg-white/10 px-3 py-2.5 text-sm font-bold text-white outline-none"
          >
            {yearOptions.map((y) => (
              <option key={y} value={y} className="text-slate-900">
                {y}
              </option>
            ))}
          </select>
          <button onClick={openNewGoal} className="flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-slate-950">
            <Plus className="size-4" /> Nova meta
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-start justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-semibold text-rose-700">
          <span>{error}</span>
          <button onClick={() => setError(null)} aria-label="Fechar">
            <X className="size-4" />
          </button>
        </div>
      )}

      {goalForm && (
        <GoalForm
          form={goalForm}
          setForm={setGoalForm}
          editing={!!editingId}
          saving={saving}
          onSave={() => void saveGoal()}
          onCancel={() => {
            setGoalForm(null);
            setEditingId(null);
          }}
        />
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Metas" value={String(goals.length)} />
        <Stat label="Concluídas" value={`${done} de ${goals.length}`} />
        <Stat label="Progresso médio" value={`${avg}%`} />
        <Stat label={`Ano de ${year} decorrido`} value={`${elapsedPct}%`} />
      </div>

      {loading ? (
        <Empty>Carregando metas...</Empty>
      ) : goals.length === 0 ? (
        <Empty>Nenhuma meta para {year}. Use “Nova meta” para criar.</Empty>
      ) : (
        <div className="grid gap-5 xl:grid-cols-2">
          {goals.map((goal) => (
            <GoalCard
              key={goal.id}
              goal={goal}
              progress={progressById.get(goal.id)!}
              entries={entries.filter((e) => e.goalId === goal.id)}
              onEdit={() => openEditGoal(goal)}
              onDelete={() => void removeGoal(goal)}
              onAddEntry={(date, value, note) => addEntry(goal, date, value, note)}
              onDeleteEntry={(entry) => void removeEntry(entry)}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function GoalCard({
  goal,
  progress,
  entries,
  onEdit,
  onDelete,
  onAddEntry,
  onDeleteEntry,
}: {
  goal: AnnualGoal;
  progress: GoalProgress;
  entries: GoalEntry[];
  onEdit: () => void;
  onDelete: () => void;
  onAddEntry: (date: string, value: number, note: string) => Promise<boolean>;
  onDeleteEntry: (entry: GoalEntry) => void;
}) {
  const style = areaStyle(goal.area);
  const status = STATUS_LABEL[progress.status];
  const [showForm, setShowForm] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const maxMonth = Math.max(...progress.monthly.map((v) => Math.abs(v)), 1);
  const snapshotMin = goal.trackingMode === "snapshot" ? Math.min(goal.startValue, ...progress.monthly.filter((v) => v > 0)) * 0.9 : 0;
  const isRunning = goal.templateKey === "saude-5km";

  return (
    <article className="flex flex-col rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ${style.soft} ${style.text}`}>
              <span className={`size-1.5 rounded-full ${style.dot}`} /> {goal.area}
            </span>
            <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${status.cls}`}>{status.label}</span>
          </div>
          <h3 className="mt-2 text-lg font-black leading-snug text-slate-950">{goal.title}</h3>
        </div>
        <div className="flex shrink-0 gap-1">
          <button onClick={onEdit} aria-label="Editar meta" className="grid size-8 place-items-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50">
            <Edit3 className="size-3.5" />
          </button>
          <button onClick={onDelete} aria-label="Excluir meta" className="grid size-8 place-items-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50">
            <Trash2 className="size-3.5" />
          </button>
        </div>
      </div>

      {goal.description && <p className="mt-2 text-sm text-slate-500">{goal.description}</p>}

      <div className="mt-5 flex items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-slate-400">{goal.trackingMode === "snapshot" ? "Valor atual" : "Até agora"}</p>
          <p className="text-2xl font-black text-slate-950">{formatGoalValue(progress.current, goal.unit)}</p>
        </div>
        <div className="text-right">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Meta</p>
          <p className="text-sm font-bold text-slate-700">{formatGoalValue(goal.targetValue, goal.unit)}</p>
        </div>
      </div>

      <div className="relative mt-3 h-3 overflow-hidden rounded-full bg-slate-100">
        <div className={`h-full rounded-full ${style.bar}`} style={{ width: `${progress.percent}%` }} />
        {progress.expectedPercent !== null && (
          <div className="absolute top-0 h-full w-0.5 bg-slate-900/60" style={{ left: `${progress.expectedPercent}%` }} title="Onde você deveria estar hoje" />
        )}
      </div>
      <div className="mt-1.5 flex justify-between text-[11px] font-bold text-slate-400">
        <span>{progress.percent}% concluído</span>
        {progress.expectedPercent !== null && <span>ritmo esperado hoje: {progress.expectedPercent}%</span>}
      </div>

      <div className="mt-4 flex flex-wrap gap-2 text-xs font-bold">
        {goal.trackingMode === "snapshot" && (
          <Chip>
            Partida {formatGoalValue(goal.startValue, goal.unit)} · faltam {formatGoalValue(Math.max(goal.targetValue - progress.current, 0), goal.unit)}
          </Chip>
        )}
        {goal.trackingMode === "sum" && <Chip>Faltam {formatGoalValue(Math.max(goal.targetValue - progress.current, 0), goal.unit)}</Chip>}
        {goal.trackingMode === "pass_fail" && (
          <>
            <Chip>{progress.current} aprovada(s)</Chip>
            <Chip tone={progress.failed ? "bad" : undefined}>{progress.failed} reprovada(s)</Chip>
          </>
        )}
        {isRunning && <Chip>{progress.activeWeeks} de 52 semanas com corrida</Chip>}
        {goal.trackingMode === "library_books" && (
          <Link to="/library" className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-slate-600 hover:bg-slate-200">
            <BookOpen className="size-3.5" /> Abrir Biblioteca
          </Link>
        )}
      </div>

      <div className="mt-5">
        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{goal.trackingMode === "snapshot" ? "Valor no fim de cada mês" : "Evolução por mês"}</p>
        <div className="mt-2 flex h-16 items-end gap-1">
          {progress.monthly.map((v, i) => {
            const h =
              goal.trackingMode === "snapshot"
                ? ((v - snapshotMin) / Math.max(Math.max(...progress.monthly, goal.targetValue) - snapshotMin, 1)) * 100
                : (Math.abs(v) / maxMonth) * 100;
            return (
              <div key={i} className="flex flex-1 flex-col items-center gap-1" title={`${MONTHS[i]}: ${formatGoalValue(v, goal.unit)}`}>
                <div className="flex h-12 w-full items-end rounded bg-slate-50">
                  <div className={`w-full rounded ${v ? style.bar : ""}`} style={{ height: `${Math.max(v ? h : 0, v ? 6 : 0)}%` }} />
                </div>
                <span className="text-[9px] font-bold text-slate-400">{MONTHS[i]?.[0]}</span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
        {goal.trackingMode !== "library_books" && (
          <button onClick={() => setShowForm((v) => !v)} className="flex items-center gap-1.5 rounded-xl bg-slate-950 px-3.5 py-2 text-xs font-bold text-white">
            {showForm ? <X className="size-3.5" /> : <Plus className="size-3.5" />} {showForm ? "Cancelar" : "Registrar evolução"}
          </button>
        )}
        {goal.trackingMode !== "library_books" && (
          <button onClick={() => setShowHistory((v) => !v)} className="flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-bold text-slate-600">
            {showHistory ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />} Histórico ({entries.length})
          </button>
        )}
      </div>

      {showForm && (
        <EntryForm
          goal={goal}
          onSubmit={async (date, value, note) => {
            const ok = await onAddEntry(date, value, note);
            if (ok) setShowForm(false);
          }}
        />
      )}

      {showHistory && (
        <ul className="mt-4 space-y-2">
          {entries.length === 0 ? (
            <li>
              <Empty>Nenhum registro ainda.</Empty>
            </li>
          ) : (
            [...entries].reverse().map((entry) => (
              <li key={entry.id} className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2 text-sm">
                <div className="min-w-0">
                  <p className="font-bold text-slate-800">
                    {goal.trackingMode === "pass_fail" ? (entry.value > 0 ? "✅ Aprovada" : "❌ Reprovada") : formatGoalValue(entry.value, goal.unit)}
                    <span className="ml-2 text-xs font-semibold text-slate-400">{entry.entryDate.split("-").reverse().join("/")}</span>
                  </p>
                  {entry.note && <p className="truncate text-xs text-slate-500">{entry.note}</p>}
                </div>
                <button onClick={() => onDeleteEntry(entry)} aria-label="Excluir registro" className="grid size-7 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-white">
                  <Trash2 className="size-3.5" />
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </article>
  );
}

function EntryForm({ goal, onSubmit }: { goal: AnnualGoal; onSubmit: (date: string, value: number, note: string) => Promise<void> }) {
  const mode = goal.trackingMode;
  const [date, setDate] = useState(todayIso());
  const [value, setValue] = useState<string>(mode === "sum" && goal.unit !== "R$" ? "1" : "");
  const [passed, setPassed] = useState(true);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const valueLabel = mode === "snapshot" ? `Saldo atual${goal.unit ? ` (${goal.unit})` : ""}` : `Quanto somar${goal.unit ? ` (${goal.unit})` : ""}`;
  const notePlaceholder =
    mode === "pass_fail" ? "Nome da cadeira e semestre (ex.: Contabilidade II — 2027/1)" : goal.unit === "R$" ? "Origem (ex.: freela, aula particular)" : "Observação (ex.: tempo, ritmo, como foi)";

  async function submit() {
    const numeric = mode === "pass_fail" ? (passed ? 1 : 0) : Number(value.replace(",", "."));
    if (mode !== "pass_fail" && !Number.isFinite(numeric)) return;
    if (mode === "pass_fail" && !note.trim()) return;
    setBusy(true);
    await onSubmit(date, numeric, note);
    setBusy(false);
  }

  const invalid = busy || (mode === "pass_fail" ? !note.trim() : value.trim() === "" || !Number.isFinite(Number(value.replace(",", "."))));

  return (
    <div className="mt-4 grid gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
      <Field label="Data">
        <input type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} />
      </Field>
      {mode === "pass_fail" ? (
        <Field label="Resultado">
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setPassed(true)} className={`rounded-xl border px-3 py-2.5 text-sm font-bold ${passed ? "border-emerald-500 bg-emerald-50 text-emerald-700" : "border-slate-200 bg-white text-slate-500"}`}>
              Aprovada
            </button>
            <button type="button" onClick={() => setPassed(false)} className={`rounded-xl border px-3 py-2.5 text-sm font-bold ${!passed ? "border-rose-500 bg-rose-50 text-rose-700" : "border-slate-200 bg-white text-slate-500"}`}>
              Reprovada
            </button>
          </div>
        </Field>
      ) : (
        <Field label={valueLabel}>
          <input inputMode="decimal" className={inputCls} value={value} onChange={(e) => setValue(e.target.value)} placeholder={mode === "snapshot" ? "Ex.: 17500" : "Ex.: 1"} />
        </Field>
      )}
      <div className="sm:col-span-2">
        <Field label={mode === "pass_fail" ? "Cadeira" : "Observação (opcional)"}>
          <input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} placeholder={notePlaceholder} />
        </Field>
      </div>
      <div className="sm:col-span-2">
        <button disabled={invalid} onClick={() => void submit()} className="flex items-center gap-2 rounded-xl bg-slate-950 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">
          <Check className="size-4" /> {busy ? "Salvando..." : "Salvar registro"}
        </button>
      </div>
    </div>
  );
}

function GoalForm({
  form,
  setForm,
  editing,
  saving,
  onSave,
  onCancel,
}: {
  form: GoalInput;
  setForm: (f: GoalInput) => void;
  editing: boolean;
  saving: boolean;
  onSave: () => void;
  onCancel: () => void;
}) {
  const modeHelp = TRACKING_MODES.find((m) => m.value === form.trackingMode)?.help;
  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-lg font-black">
          {editing ? <Edit3 className="size-5" /> : <Target className="size-5" />} {editing ? "Editar meta" : "Nova meta"}
        </h3>
        <button onClick={onCancel} aria-label="Fechar" className="grid size-9 place-items-center rounded-xl border border-slate-200 text-slate-500">
          <X className="size-4" />
        </button>
      </div>
      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <div className="md:col-span-2">
          <Field label="Meta">
            <input className={inputCls} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Ex.: Correr uma meia maratona" />
          </Field>
        </div>
        <Field label="Área">
          <select className={inputCls} value={form.area} onChange={(e) => setForm({ ...form, area: e.target.value })}>
            {GOAL_AREAS.map((a) => (
              <option key={a}>{a}</option>
            ))}
          </select>
        </Field>
        <Field label="Como medir">
          <select className={inputCls} value={form.trackingMode} onChange={(e) => setForm({ ...form, trackingMode: e.target.value as TrackingMode })}>
            {TRACKING_MODES.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
          {modeHelp && <p className="mt-1.5 text-xs text-slate-500">{modeHelp}</p>}
        </Field>
        <Field label="Unidade (use R$ para dinheiro)">
          <input className={inputCls} value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} placeholder="Ex.: R$, km, livros, treinos" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Ponto de partida">
            <input type="number" className={inputCls} value={form.startValue} onChange={(e) => setForm({ ...form, startValue: Number(e.target.value) })} />
          </Field>
          <Field label="Alvo">
            <input type="number" min="0" className={inputCls} value={form.targetValue} onChange={(e) => setForm({ ...form, targetValue: Number(e.target.value) })} />
          </Field>
        </div>
        <div className="md:col-span-2">
          <Field label="Como vou registrar (opcional)">
            <textarea rows={2} className={`${inputCls} resize-none`} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </Field>
        </div>
      </div>
      <button disabled={saving || !form.title.trim()} onClick={onSave} className="mt-5 flex items-center gap-2 rounded-xl bg-slate-950 px-5 py-3 text-sm font-bold text-white disabled:opacity-50">
        <Save className="size-4" /> {saving ? "Salvando..." : editing ? "Salvar alterações" : "Criar meta"}
      </button>
    </div>
  );
}

function Chip({ children, tone }: { children: React.ReactNode; tone?: "bad" | undefined }) {
  return <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 ${tone === "bad" ? "bg-rose-50 text-rose-700" : "bg-slate-100 text-slate-600"}`}>{children}</span>;
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
      <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-400">
        <Flag className="size-3" /> {label}
      </p>
      <p className="mt-2 text-3xl font-black text-slate-950">{value}</p>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-2 block text-sm font-bold text-slate-700">{label}</span>
      {children}
    </label>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <div className="rounded-2xl bg-slate-50 p-5 text-sm font-semibold text-slate-500">{children}</div>;
}
