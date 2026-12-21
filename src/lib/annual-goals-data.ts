import { supabase } from "@/integrations/supabase/client";

const db = supabase as any;

export type TrackingMode = "sum" | "snapshot" | "pass_fail" | "library_books";

export const TRACKING_MODES: { value: TrackingMode; label: string; help: string }[] = [
  { value: "sum", label: "Soma dos registros", help: "Cada registro soma ao total (ex.: R$ faturados, corridas feitas)." },
  { value: "snapshot", label: "Último valor", help: "Vale o registro mais recente (ex.: saldo de uma reserva, peso)." },
  { value: "pass_fail", label: "Aprovado / reprovado", help: "Cada registro é um item aprovado ou reprovado (ex.: cadeiras)." },
  { value: "library_books", label: "Livros da Biblioteca", help: "Conta automaticamente os livros concluídos no ano na Biblioteca." },
];

export const GOAL_AREAS = ["Faculdade", "Saúde", "Profissional", "Educação", "Financeiro", "Pessoal", "Outros"] as const;

type AreaStyle = { dot: string; soft: string; text: string; bar: string };

const OTHER_STYLE: AreaStyle = { dot: "bg-slate-500", soft: "bg-slate-100", text: "text-slate-700", bar: "bg-slate-500" };

export const AREA_STYLES: Record<string, AreaStyle> = {
  Faculdade: { dot: "bg-indigo-500", soft: "bg-indigo-50", text: "text-indigo-700", bar: "bg-indigo-500" },
  "Saúde": { dot: "bg-emerald-500", soft: "bg-emerald-50", text: "text-emerald-700", bar: "bg-emerald-500" },
  Profissional: { dot: "bg-amber-500", soft: "bg-amber-50", text: "text-amber-700", bar: "bg-amber-500" },
  "Educação": { dot: "bg-sky-500", soft: "bg-sky-50", text: "text-sky-700", bar: "bg-sky-500" },
  Financeiro: { dot: "bg-violet-500", soft: "bg-violet-50", text: "text-violet-700", bar: "bg-violet-500" },
  Pessoal: { dot: "bg-rose-500", soft: "bg-rose-50", text: "text-rose-700", bar: "bg-rose-500" },
  Outros: OTHER_STYLE,
};

export function areaStyle(area: string): AreaStyle {
  return AREA_STYLES[area] ?? OTHER_STYLE;
}

export type AnnualGoal = {
  id: string;
  year: number;
  templateKey: string | null;
  area: string;
  title: string;
  description: string;
  trackingMode: TrackingMode;
  unit: string;
  startValue: number;
  targetValue: number;
  sortOrder: number;
};

export type GoalInput = Omit<AnnualGoal, "id" | "templateKey">;

export type GoalEntry = {
  id: string;
  goalId: string;
  entryDate: string;
  value: number;
  note: string;
};

export type EntryInput = Omit<GoalEntry, "id">;

/** Metas de 2027 pedidas pela usuária. Os alvos marcados como "ajuste" podem ser editados na tela. */
export const GOALS_2027: (GoalInput & { templateKey: string })[] = [
  {
    templateKey: "faculdade-aprovacao",
    year: 2027,
    area: "Faculdade",
    title: "Passar em 100% das cadeiras nos dois semestres",
    description:
      "Registre cada cadeira ao sair a nota final (aprovada ou reprovada). Ajuste o alvo para o total de cadeiras em que você se matricular nos dois semestres.",
    trackingMode: "pass_fail",
    unit: "cadeiras",
    startValue: 0,
    targetValue: 10,
    sortOrder: 1,
  },
  {
    templateKey: "saude-5km",
    year: 2027,
    area: "Saúde",
    title: "Correr 5 km com consistência",
    description:
      "Registre cada corrida de 5 km (valor 1, com tempo ou ritmo na observação). Alvo inicial: 48 corridas, cerca de uma por semana. As semanas com corrida aparecem no painel.",
    trackingMode: "sum",
    unit: "corridas de 5 km",
    startValue: 0,
    targetValue: 48,
    sortOrder: 2,
  },
  {
    templateKey: "profissional-renda-extra",
    year: 2027,
    area: "Profissional",
    title: "Faturar pelo menos R$ 2.000 com renda extra",
    description: "Registre cada valor recebido com renda extra e diga a origem na observação.",
    trackingMode: "sum",
    unit: "R$",
    startValue: 0,
    targetValue: 2000,
    sortOrder: 3,
  },
  {
    templateKey: "educacao-12-livros",
    year: 2027,
    area: "Educação",
    title: "Ler 12 livros no ano",
    description:
      "Contado automaticamente: livros com status “Concluído” e data de término em 2027 na Biblioteca.",
    trackingMode: "library_books",
    unit: "livros",
    startValue: 0,
    targetValue: 12,
    sortOrder: 4,
  },
  {
    templateKey: "financeiro-reserva-25k",
    year: 2027,
    area: "Financeiro",
    title: "Aumentar a reserva de emergência para R$ 25.000",
    description: "Ponto de partida: R$ 16.000. Registre o saldo atual da reserva sempre que atualizar (por exemplo, todo mês).",
    trackingMode: "snapshot",
    unit: "R$",
    startValue: 16000,
    targetValue: 25000,
    sortOrder: 5,
  },
];

function mapGoal(row: any): AnnualGoal {
  return {
    id: row.id,
    year: Number(row.year),
    templateKey: row.template_key ?? null,
    area: row.area,
    title: row.title,
    description: row.description ?? "",
    trackingMode: row.tracking_mode,
    unit: row.unit ?? "",
    startValue: Number(row.start_value ?? 0),
    targetValue: Number(row.target_value ?? 1),
    sortOrder: Number(row.sort_order ?? 0),
  };
}

function mapEntry(row: any): GoalEntry {
  return {
    id: row.id,
    goalId: row.goal_id,
    entryDate: row.entry_date,
    value: Number(row.value ?? 0),
    note: row.note ?? "",
  };
}

function goalColumns(input: GoalInput) {
  return {
    year: input.year,
    area: input.area,
    title: input.title.trim(),
    description: input.description.trim() || null,
    tracking_mode: input.trackingMode,
    unit: input.unit.trim(),
    start_value: input.startValue,
    target_value: input.targetValue,
    sort_order: input.sortOrder,
  };
}

/** Cria as metas-modelo do ano que ainda não existem. Não altera nem recria metas existentes. */
export async function ensureTemplateGoals(userId: string, year: number) {
  const templates = year === 2027 ? GOALS_2027 : [];
  if (!templates.length) return;
  const { error } = await db.from("annual_goals").upsert(
    templates.map((goal) => ({ user_id: userId, template_key: goal.templateKey, ...goalColumns(goal) })),
    { onConflict: "user_id,year,template_key", ignoreDuplicates: true },
  );
  if (error) throw error;
}

export async function fetchGoals(year: number): Promise<AnnualGoal[]> {
  const { data, error } = await db
    .from("annual_goals")
    .select("*")
    .eq("year", year)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data ?? []).map(mapGoal);
}

export async function fetchGoalYears(): Promise<number[]> {
  const { data, error } = await db.from("annual_goals").select("year");
  if (error) throw error;
  return [...new Set<number>((data ?? []).map((row: any) => Number(row.year)))].sort((a, b) => a - b);
}

export async function fetchEntries(goalIds: string[]): Promise<GoalEntry[]> {
  if (!goalIds.length) return [];
  const { data, error } = await db
    .from("annual_goal_entries")
    .select("*")
    .in("goal_id", goalIds)
    .order("entry_date", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data ?? []).map(mapEntry);
}

/** Datas de término (YYYY-MM-DD) dos livros concluídos no ano. */
export async function fetchFinishedBookDates(year: number): Promise<string[]> {
  const { data, error } = await db
    .from("books")
    .select("finished_at")
    .eq("status", "Concluído")
    .gte("finished_at", `${year}-01-01`)
    .lte("finished_at", `${year}-12-31`);
  if (error) throw error;
  return (data ?? []).map((row: any) => String(row.finished_at).slice(0, 10));
}

export async function createGoal(userId: string, input: GoalInput): Promise<AnnualGoal> {
  const { data, error } = await db
    .from("annual_goals")
    .insert({ user_id: userId, ...goalColumns(input) })
    .select("*")
    .single();
  if (error) throw error;
  return mapGoal(data);
}

export async function updateGoal(id: string, input: GoalInput): Promise<AnnualGoal> {
  const { data, error } = await db.from("annual_goals").update(goalColumns(input)).eq("id", id).select("*").single();
  if (error) throw error;
  return mapGoal(data);
}

export async function deleteGoal(id: string) {
  const { error } = await db.from("annual_goals").delete().eq("id", id);
  if (error) throw error;
}

export async function createEntry(userId: string, input: EntryInput): Promise<GoalEntry> {
  const { data, error } = await db
    .from("annual_goal_entries")
    .insert({
      user_id: userId,
      goal_id: input.goalId,
      entry_date: input.entryDate,
      value: input.value,
      note: input.note.trim() || null,
    })
    .select("*")
    .single();
  if (error) throw error;
  return mapEntry(data);
}

export async function deleteEntry(id: string) {
  const { error } = await db.from("annual_goal_entries").delete().eq("id", id);
  if (error) throw error;
}

// ---------- Cálculo de progresso ----------

export type GoalProgress = {
  current: number;
  percent: number;
  expectedPercent: number | null;
  status: "concluida" | "no-ritmo" | "atras" | "nao-comecou" | "perdida" | "encerrada";
  failed: number;
  activeWeeks: number;
  monthly: number[];
  count: number;
};

function clamp(n: number, min = 0, max = 100) {
  return Math.max(min, Math.min(max, n));
}

/** Fração do ano já decorrida (0 antes do ano, 1 depois). */
export function yearElapsed(year: number, today = new Date()) {
  const start = new Date(year, 0, 1).getTime();
  const end = new Date(year + 1, 0, 1).getTime();
  const now = today.getTime();
  if (now <= start) return 0;
  if (now >= end) return 1;
  return (now - start) / (end - start);
}

function isoWeekKey(date: string) {
  const d = new Date(`${date}T12:00:00`);
  const day = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - day + 3);
  const firstThursday = new Date(d.getFullYear(), 0, 4);
  const week = 1 + Math.round(((d.getTime() - firstThursday.getTime()) / 86400000 - 3 + ((firstThursday.getDay() + 6) % 7)) / 7);
  return `${d.getFullYear()}-${week}`;
}

export function computeProgress(goal: AnnualGoal, entries: GoalEntry[], bookDates: string[], today = new Date()): GoalProgress {
  const monthly: number[] = Array.from({ length: 12 }, () => 0);
  const addToMonth = (date: string, amount: number) => {
    const m = Number(date.slice(5, 7)) - 1;
    if (m >= 0 && m < 12) monthly[m] = (monthly[m] ?? 0) + amount;
  };
  let current = goal.startValue;
  let failed = 0;
  let count = 0;

  const inYear = entries.filter((e) => e.entryDate.startsWith(String(goal.year)));

  if (goal.trackingMode === "library_books") {
    current = bookDates.length;
    count = bookDates.length;
    bookDates.forEach((d) => addToMonth(d, 1));
  } else if (goal.trackingMode === "snapshot") {
    const sorted = [...entries].sort((a, b) => a.entryDate.localeCompare(b.entryDate));
    const latest = sorted[sorted.length - 1];
    if (latest) current = latest.value;
    count = sorted.length;
    let last = goal.startValue;
    for (let m = 0; m < 12; m += 1) {
      const prefix = `${goal.year}-${String(m + 1).padStart(2, "0")}`;
      const inMonth = sorted.filter((e) => e.entryDate.startsWith(prefix));
      const monthLast = inMonth[inMonth.length - 1];
      if (monthLast) last = monthLast.value;
      // Meses que ainda não chegaram ficam vazios.
      monthly[m] = new Date(goal.year, m, 1) <= today ? last : 0;
    }
  } else if (goal.trackingMode === "pass_fail") {
    const passed = inYear.filter((e) => e.value > 0).length;
    failed = inYear.filter((e) => e.value <= 0).length;
    current = passed;
    count = inYear.length;
    inYear.forEach((e) => {
      if (e.value > 0) addToMonth(e.entryDate, 1);
    });
  } else {
    current = goal.startValue + inYear.reduce((sum, e) => sum + e.value, 0);
    count = inYear.length;
    inYear.forEach((e) => addToMonth(e.entryDate, e.value));
  }

  const span = goal.targetValue - goal.startValue;
  const percent = span > 0 ? clamp(((current - goal.startValue) / span) * 100) : current >= goal.targetValue ? 100 : 0;
  const elapsed = yearElapsed(goal.year, today);
  const expectedPercent = elapsed > 0 && elapsed < 1 ? Math.round(elapsed * 100) : null;

  let status: GoalProgress["status"];
  if (goal.trackingMode === "pass_fail" && failed > 0) status = "perdida";
  else if (current >= goal.targetValue) status = "concluida";
  else if (elapsed === 0) status = "nao-comecou";
  else if (elapsed >= 1) status = "encerrada";
  else if (goal.trackingMode === "pass_fail") status = "no-ritmo";
  else status = percent + 5 >= elapsed * 100 ? "no-ritmo" : "atras";

  const activeWeeks = new Set(inYear.filter((e) => e.value > 0).map((e) => isoWeekKey(e.entryDate))).size;

  return { current, percent: Math.round(percent), expectedPercent, status, failed, activeWeeks, monthly, count };
}

export function formatGoalValue(value: number, unit: string) {
  if (unit === "R$") {
    return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: value % 1 ? 2 : 0 }).format(value);
  }
  const n = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 }).format(value);
  return unit ? `${n} ${unit}` : n;
}
