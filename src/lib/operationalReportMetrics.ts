import type { Task } from "@/types";
import { STATUS_LABELS } from "@/types";
import { buildCategoryData, buildCollaboratorData, buildProjectData, buildTaskHoursData } from "@/lib/reportMetrics";

export interface OperationalReportContext {
  reporterName: string;
  reporterEmail: string;
  managerName?: string;
  managerEmail?: string;
}

export type HoursAlertLevel = "ok" | "atencao" | "excedido";

export interface HoursSummary {
  horasContratadas?: number;
  horasFeitas: number;
  horasAlocadas: number;
  horasComprometidas: number;
  horasRestantes?: number;
  percentual?: number;
  alertLevel?: HoursAlertLevel;
}

export interface OperationalReportMetrics {
  total: number;
  concluido: number;
  emAndamento: number;
  pendente: number;
  cancelado: number;
  taxaConclusao: number;
  totalEstimado: number;
  totalPrevisto: number;
  comImpeditivo: number;
  statusBreakdown: { label: string; value: number; pct: number }[];
  projectSummary: ReturnType<typeof buildProjectData>;
  collaboratorSummary: ReturnType<typeof buildCollaboratorData>;
  categorySummary: ReturnType<typeof buildCategoryData>;
  taskHours: ReturnType<typeof buildTaskHoursData>;
  impeditivos: Task[];
  activeTasks: Task[];
  deliveredThisWeek: Task[];
  deliveredThisMonth: Task[];
  monthTasks: Task[];
  periodLabel: string;
  hoursSummary: HoursSummary;
  cumulativeOverage: CumulativeOverageResult;
}

/** Rounds to 2 decimals to avoid floating-point artifacts (e.g. 6.0799999999999998) from summing hour fractions. */
export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function formatMonthLabel(date: Date): string {
  const label = date.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function getBusinessDaysInMonth(date = new Date()): number {
  const year = date.getFullYear();
  const month = date.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  let count = 0;
  for (let day = 1; day <= daysInMonth; day++) {
    const dow = new Date(year, month, day).getDay();
    if (dow !== 0 && dow !== 6) count++;
  }
  return count;
}

export function resolveHorasContratadasMes(
  settings: { horasContratadasDia?: number; horasContratadasMes?: number } | undefined,
  ref = new Date(),
): number | undefined {
  if (!settings) return undefined;
  if (settings.horasContratadasDia !== undefined && settings.horasContratadasDia !== null) {
    return Math.round(settings.horasContratadasDia * getBusinessDaysInMonth(ref) * 100) / 100;
  }
  return settings.horasContratadasMes;
}

function parseDateOnly(dateStr: string): Date | null {
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}

function getWeekBounds(date = new Date()) {
  const ref = new Date(date);
  ref.setHours(0, 0, 0, 0);
  const day = ref.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const start = new Date(ref);
  start.setDate(ref.getDate() + diffToMonday);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  end.setHours(23, 59, 59, 999);
  return { start, end };
}

function getMonthBounds(date = new Date()) {
  const start = new Date(date.getFullYear(), date.getMonth(), 1);
  const end = new Date(date.getFullYear(), date.getMonth() + 1, 0);
  end.setHours(23, 59, 59, 999);
  return { start, end };
}

export function getTaskDeliveryDate(task: Task): string | undefined {
  return task.dataConclusao?.trim() || task.dataEntrega?.trim() || undefined;
}

export function isTaskDeliveredThisWeek(task: Task, ref = new Date()): boolean {
  if (task.status !== "concluido") return false;
  const deliveryDate = getTaskDeliveryDate(task);
  if (!deliveryDate) return false;
  const date = parseDateOnly(deliveryDate);
  if (!date) return false;
  const { start, end } = getWeekBounds(ref);
  return date >= start && date <= end;
}

export function isTaskDeliveredThisMonth(task: Task, ref = new Date()): boolean {
  if (task.status !== "concluido") return false;
  const deliveryDate = getTaskDeliveryDate(task);
  if (!deliveryDate) return false;
  const date = parseDateOnly(deliveryDate);
  if (!date) return false;
  const { start, end } = getMonthBounds(ref);
  return date >= start && date <= end;
}

function parseFlexibleDate(dateStr?: string): Date | null {
  if (!dateStr?.trim()) return null;
  const only = dateStr.trim().slice(0, 10);
  const parsed = parseDateOnly(only);
  if (parsed) return parsed;
  const fallback = new Date(dateStr);
  return Number.isNaN(fallback.getTime()) ? null : fallback;
}

function isDateInMonth(date: Date, ref: Date): boolean {
  const { start, end } = getMonthBounds(ref);
  return date >= start && date <= end;
}

/**
 * Recorte do mês corrente para o report da Belas Artes:
 * - tarefas abertas entram como horas já alocadas neste mês;
 * - concluídas entram pela data de entrega/conclusão;
 * - canceladas entram se alguma data relevante cair no mês.
 */
export function isTaskInMonth(task: Task, ref = new Date()): boolean {
  if (task.status === "pendente" || task.status === "em_andamento") return true;

  if (task.status === "concluido") {
    if (isTaskDeliveredThisMonth(task, ref)) return true;
    if (getTaskDeliveryDate(task)) return false;
    const fallback = parseFlexibleDate(task.updatedAt) ?? parseFlexibleDate(task.createdAt);
    return fallback ? isDateInMonth(fallback, ref) : false;
  }

  const candidates = [task.dataConclusao, task.dataEntrega, task.dueDate, task.updatedAt, task.createdAt];
  return candidates.some((value) => {
    const parsed = parseFlexibleDate(value);
    return parsed ? isDateInMonth(parsed, ref) : false;
  });
}

export function filterTasksForMonth(tasks: Task[], ref = new Date()): Task[] {
  return tasks.filter((task) => isTaskInMonth(task, ref));
}

export function buildHoursSummary(
  tasks: Task[],
  horasContratadasMes: number | undefined,
  ref = new Date(),
): HoursSummary {
  const horasFeitas = round2(tasks
    .filter((t) => isTaskDeliveredThisMonth(t, ref))
    .reduce((sum, t) => sum + (t.tempoPrevisto ?? t.tempoEstimado ?? 0), 0));

  // Horas já alocadas em tarefas pendentes/em andamento (ainda não concluídas) —
  // representam compromisso já assumido, mesmo sem o trabalho ter terminado.
  const horasAlocadas = round2(tasks
    .filter((t) => t.status === "pendente" || t.status === "em_andamento")
    .reduce((sum, t) => sum + (t.tempoPrevisto ?? t.tempoEstimado ?? 0), 0));

  const horasComprometidas = round2(horasFeitas + horasAlocadas);

  if (horasContratadasMes === undefined || horasContratadasMes === null) {
    return { horasFeitas, horasAlocadas, horasComprometidas };
  }

  const horasRestantes = round2(Math.max(0, horasContratadasMes - horasComprometidas));
  const percentual = horasContratadasMes > 0 ? Math.round((horasComprometidas / horasContratadasMes) * 100) : 0;
  const alertLevel: HoursAlertLevel = percentual >= 100 ? "excedido" : percentual >= 85 ? "atencao" : "ok";

  return {
    horasContratadas: horasContratadasMes,
    horasFeitas,
    horasAlocadas,
    horasComprometidas,
    horasRestantes,
    percentual,
    alertLevel,
  };
}

export type HoursScopeState = "own" | "needs-selection" | "no-hours-configured" | "ready";

export interface ScopedHoursResult {
  summary: HoursSummary;
  state: HoursScopeState;
  scopeLabel?: string;
  cumulativeOverage: CumulativeOverageResult;
}

interface SubordinateHours {
  id: string;
  name: string;
  horasContratadasMes?: number;
  horasContratadasDia?: number;
  valorContratadoMes?: number;
}

interface CumulativeSettings {
  horasContratadasDia?: number;
  horasContratadasMes?: number;
  valorContratadoMes?: number;
}

export interface CumulativeOverageResult {
  /** Soma das horas excedentes (feitas/comprometidas além do contratado) de todos os meses acompanhados, sem zerar ao virar o mês. */
  horasAcumuladasUltrapassadas: number;
  /** Valor contratado do mês ÷ horas contratadas do mês — usado para estimar o custo das horas extras. */
  valorHora?: number;
  /** Estimativa do valor das horas excedentes acumuladas ainda não cobertas pelo contrato. */
  valorAcumuladoNaoPago?: number;
  monthsConsidered: number;
  sinceDate?: Date;
}

function monthStart(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

/**
 * Soma, mês a mês, o quanto as horas comprometidas ultrapassaram as horas contratadas — sem
 * compensar meses "de folga", já que o pedido é acumular apenas os excedentes cobrados do contrato.
 * Meses passados usam apenas horas feitas (entregues); o mês corrente também soma as horas já
 * alocadas em tarefas abertas, para alertar antes de fechar o mês.
 */
export function buildCumulativeOverage(
  tasks: Task[],
  settings: CumulativeSettings | undefined,
  ref = new Date(),
): CumulativeOverageResult {
  if (!settings || (settings.horasContratadasDia === undefined && settings.horasContratadasMes === undefined)) {
    return { horasAcumuladasUltrapassadas: 0, monthsConsidered: 0 };
  }

  const currentMonth = monthStart(ref);

  const relevantDates = tasks
    .map((t) => t.dataConclusao || t.dataEntrega || t.createdAt)
    .filter((d): d is string => Boolean(d))
    .map((d) => new Date(d))
    .filter((d) => !Number.isNaN(d.getTime()));

  let cursor = relevantDates.length > 0
    ? monthStart(new Date(Math.min(...relevantDates.map((d) => d.getTime()))))
    : currentMonth;

  const minCursor = new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 35, 1);
  if (cursor < minCursor) cursor = minCursor;
  if (cursor > currentMonth) cursor = currentMonth;

  const sinceDate = cursor;

  const horasAlocadasAtuais = round2(tasks
    .filter((t) => t.status === "pendente" || t.status === "em_andamento")
    .reduce((sum, t) => sum + (t.tempoPrevisto ?? t.tempoEstimado ?? 0), 0));

  let acumulado = 0;
  let monthsConsidered = 0;

  while (cursor <= currentMonth) {
    const contratadas = resolveHorasContratadasMes(settings, cursor);
    if (contratadas !== undefined) {
      const feitas = round2(tasks
        .filter((t) => isTaskDeliveredThisMonth(t, cursor))
        .reduce((sum, t) => sum + (t.tempoPrevisto ?? t.tempoEstimado ?? 0), 0));
      const isCurrentMonth = cursor.getTime() === currentMonth.getTime();
      const comprometidas = isCurrentMonth ? round2(feitas + horasAlocadasAtuais) : feitas;
      acumulado += Math.max(0, round2(comprometidas - contratadas));
      monthsConsidered++;
    }
    cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
  }

  acumulado = round2(acumulado);

  const horasContratadasAtual = resolveHorasContratadasMes(settings, ref);
  const valorHora =
    settings.valorContratadoMes !== undefined && horasContratadasAtual !== undefined && horasContratadasAtual > 0
      ? round2(settings.valorContratadoMes / horasContratadasAtual)
      : undefined;

  return {
    horasAcumuladasUltrapassadas: acumulado,
    valorHora,
    valorAcumuladoNaoPago: valorHora !== undefined ? round2(acumulado * valorHora) : undefined,
    monthsConsidered,
    sinceDate,
  };
}

export function formatCurrencyBRL(value: number): string {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);
}

/**
 * Resolves which hours summary to show for the "Horas contratadas" widget.
 * For a team leader, the widget must reflect a specific collaborator's own contracted
 * hours (never the manager's), so it requires an explicit collaboratorId selection.
 */
export function resolveScopedHours(params: {
  isTeamLeader: boolean;
  tasks: Task[];
  ownSettings?: CumulativeSettings;
  subordinates: SubordinateHours[];
  collaboratorId: string;
  ref?: Date;
}): ScopedHoursResult {
  const { isTeamLeader, tasks, ownSettings, subordinates, collaboratorId, ref } = params;

  if (!isTeamLeader) {
    const horasContratadasMes = resolveHorasContratadasMes(ownSettings, ref);
    const summary = buildHoursSummary(tasks, horasContratadasMes, ref);
    return { summary, state: "own", cumulativeOverage: buildCumulativeOverage(tasks, ownSettings, ref) };
  }

  if (!collaboratorId) {
    return {
      summary: buildHoursSummary([], undefined, ref),
      state: "needs-selection",
      cumulativeOverage: buildCumulativeOverage([], undefined, ref),
    };
  }

  const collaborator = subordinates.find((s) => s.id === collaboratorId);
  const scopedTasks = tasks.filter((t) => t.assignedUserId === collaboratorId);
  const horasContratadasMes = resolveHorasContratadasMes(collaborator, ref);
  const summary = buildHoursSummary(scopedTasks, horasContratadasMes, ref);

  return {
    summary,
    state: horasContratadasMes === undefined ? "no-hours-configured" : "ready",
    scopeLabel: collaborator?.name,
    cumulativeOverage: buildCumulativeOverage(scopedTasks, collaborator, ref),
  };
}

export function formatShortDate(dateStr?: string) {
  if (!dateStr?.trim()) return "—";
  const date = parseDateOnly(dateStr);
  if (!date) return "—";
  return date.toLocaleDateString("pt-BR");
}

export function buildOperationalReportMetrics(
  tasks: Task[],
  horasContratadasMes?: number,
  cumulativeSettings?: CumulativeSettings,
  ref = new Date(),
): OperationalReportMetrics {
  const monthTasks = filterTasksForMonth(tasks, ref);
  const total = monthTasks.length;
  const concluido = monthTasks.filter((t) => t.status === "concluido").length;
  const emAndamento = monthTasks.filter((t) => t.status === "em_andamento").length;
  const pendente = monthTasks.filter((t) => t.status === "pendente").length;
  const cancelado = monthTasks.filter((t) => t.status === "cancelado").length;
  const taxaConclusao = total > 0 ? Math.round((concluido / total) * 100) : 0;
  const totalEstimado = round2(monthTasks.reduce((s, t) => s + (t.tempoEstimado ?? 0), 0));
  const totalPrevisto = round2(monthTasks.reduce((s, t) => s + (t.tempoPrevisto ?? 0), 0));
  const comImpeditivo = monthTasks.filter((t) => t.impeditivo?.trim()).length;

  const statusBreakdown = (["concluido", "em_andamento", "pendente", "cancelado"] as const)
    .map((status) => {
      const value = monthTasks.filter((t) => t.status === status).length;
      return {
        label: STATUS_LABELS[status],
        value,
        pct: total > 0 ? Math.round((value / total) * 100) : 0,
      };
    })
    .filter((s) => s.value > 0);

  return {
    total,
    concluido,
    emAndamento,
    pendente,
    cancelado,
    taxaConclusao,
    totalEstimado,
    totalPrevisto,
    comImpeditivo,
    statusBreakdown,
    projectSummary: buildProjectData(monthTasks),
    collaboratorSummary: buildCollaboratorData(monthTasks),
    categorySummary: buildCategoryData(monthTasks),
    taskHours: buildTaskHoursData(monthTasks),
    impeditivos: monthTasks.filter((t) => t.impeditivo?.trim()),
    activeTasks: monthTasks.filter((t) => t.status === "em_andamento" || t.status === "pendente"),
    deliveredThisWeek: monthTasks.filter((t) => isTaskDeliveredThisWeek(t, ref)),
    deliveredThisMonth: monthTasks.filter((t) => isTaskDeliveredThisMonth(t, ref)),
    monthTasks,
    periodLabel: formatMonthLabel(ref),
    hoursSummary: buildHoursSummary(monthTasks, horasContratadasMes, ref),
    cumulativeOverage: buildCumulativeOverage(tasks, cumulativeSettings, ref),
  };
}

export function formatReportDate(date = new Date()) {
  return date.toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

export function formatReportFileDate(date = new Date()) {
  return date.toISOString().split("T")[0];
}

export function buildReportFilenames(prefix = "report-mensal", date = new Date()) {
  const month = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
  return {
    excel: `${prefix}_${month}.xlsx`,
    pdfIndicadores: `${prefix}-indicadores_${month}.pdf`,
    pdfRelatorio: `${prefix}-relatorio_${month}.pdf`,
    eml: `${prefix}_${month}.eml`,
  };
}

function buildHoursEmailLines(hours: HoursSummary): string[] {
  const lines: string[] = [];
  if (hours.horasContratadas !== undefined) {
    const alertText =
      hours.alertLevel === "excedido"
        ? " ⚠ horas contratadas ultrapassadas"
        : hours.alertLevel === "atencao"
          ? " ⚠ perto do limite mensal"
          : "";
    lines.push(
      `• Horas do mês: ${hours.horasFeitas}h feitas + ${hours.horasAlocadas}h alocadas em tarefas abertas = ${hours.horasComprometidas}h de ${hours.horasContratadas}h contratadas (restam ${hours.horasRestantes}h)${alertText}`,
    );
  }
  return lines;
}

export function buildEmailSubject(context: OperationalReportContext, date = new Date()) {
  return `Report Mensal — ${context.reporterName} — ${formatMonthLabel(date)}`;
}

export function buildEmailBody(
  context: OperationalReportContext,
  metrics: OperationalReportMetrics,
  filenames: ReturnType<typeof buildReportFilenames>,
  date = new Date(),
) {
  const greeting = context.managerName ? `Olá, ${context.managerName},` : "Olá,";

  return [
    greeting,
    "",
    `Segue o meu report mensal de tarefas e horas, referente a ${metrics.periodLabel}.`,
    "",
    "Resumo dos indicadores do mês:",
    `• Total de tarefas: ${metrics.total}`,
    `• Concluídas: ${metrics.concluido} (${metrics.taxaConclusao}%)`,
    `• Em andamento: ${metrics.emAndamento}`,
    `• Pendentes: ${metrics.pendente}`,
    `• Com impeditivo: ${metrics.comImpeditivo}`,
    `• Horas estimadas: ${metrics.totalEstimado}h | previstas: ${metrics.totalPrevisto}h`,
    ...buildHoursEmailLines(metrics.hoursSummary),
    "",
    "Anexos incluídos neste e-mail:",
    `• ${filenames.excel} — relatório mensal de tarefas e horas (Excel)`,
    `• ${filenames.pdfIndicadores} — indicadores consolidados do mês`,
    `• ${filenames.pdfRelatorio} — visão geral com gráficos e tabela do mês`,
    "",
    "Atenciosamente,",
  ].join("\r\n");
}

const EMAIL_FONT = "'Aptos','Segoe UI',Helvetica,sans-serif";
const EMAIL_BASE = `font-family:${EMAIL_FONT};font-size:12pt;color:#000000;line-height:1.35;mso-line-height-rule:exactly;`;

function htmlP(extra = "") {
  return `<p style="margin:0 0 2px;${EMAIL_BASE}${extra}">`;
}

function htmlSection() {
  return `<p style="margin:10px 0 3px;${EMAIL_BASE}">`;
}

function htmlLi(text: string) {
  return `<li style="margin:0 0 1px;${EMAIL_BASE}">${text}</li>`;
}

function esc(text: string) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function buildEmailHtmlBody(
  context: OperationalReportContext,
  metrics: OperationalReportMetrics,
  filenames: ReturnType<typeof buildReportFilenames>,
  date = new Date(),
) {
  const greeting = context.managerName ? `Olá, ${context.managerName},` : "Olá,";

  const indicatorItems = [
    `Total de tarefas: ${metrics.total}`,
    `Concluídas: ${metrics.concluido} (${metrics.taxaConclusao}%)`,
    `Em andamento: ${metrics.emAndamento}`,
    `Pendentes: ${metrics.pendente}`,
    `Com impeditivo: ${metrics.comImpeditivo}`,
    `Horas estimadas: ${metrics.totalEstimado}h | previstas: ${metrics.totalPrevisto}h`,
    ...buildHoursEmailLines(metrics.hoursSummary).map((line) => line.replace(/^•\s*/, "")),
  ];

  const attachmentItems = [
    `${esc(filenames.excel)} — relatório mensal de tarefas e horas (Excel)`,
    `${esc(filenames.pdfIndicadores)} — indicadores consolidados do mês`,
    `${esc(filenames.pdfRelatorio)} — visão geral com gráficos e tabela do mês`,
  ];

  return [
    "<!DOCTYPE html>",
    "<html>",
    "<head>",
    '<meta charset="utf-8">',
    "<!--[if mso]>",
    `<style>body,p,li,ul{font-family:Aptos,sans-serif;font-size:12pt;}</style>`,
    "<![endif]-->",
    "</head>",
    `<body lang="PT-BR" style="margin:0;padding:0;${EMAIL_BASE}">`,
    `${htmlP()}${esc(greeting)}</p>`,
    `${htmlP()}${esc(`Segue o meu report mensal de tarefas e horas, referente a ${metrics.periodLabel}.`)}</p>`,
    `${htmlSection()}Resumo dos indicadores do mês:</p>`,
    `<ul style="margin:0 0 4px 20px;padding:0;${EMAIL_BASE}">`,
    ...indicatorItems.map((item) => htmlLi(esc(item))),
    "</ul>",
    `${htmlSection()}Anexos incluídos neste e-mail:</p>`,
    `<ul style="margin:0 0 4px 20px;padding:0;${EMAIL_BASE}">`,
    ...attachmentItems.map((item) => htmlLi(item)),
    "</ul>",
    `${htmlSection()}Atenciosamente,</p>`,
    `<p style="margin:0;${EMAIL_BASE}"><br></p>`,
    "</body></html>",
  ].join("");
}
