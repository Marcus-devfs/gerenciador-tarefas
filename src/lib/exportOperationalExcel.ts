import type { Task } from "@/types";
import { STATUS_LABELS, PRIORITY_LABELS } from "@/types";
import type { OperationalReportContext, OperationalReportMetrics } from "@/lib/operationalReportMetrics";
import { formatReportDate, formatShortDate, getTaskDeliveryDate } from "@/lib/operationalReportMetrics";
import { taskHours } from "@/lib/reportMetrics";

const BRAND = "FFF39519";
const BRAND_DARK = "FFB36A09";
const BRAND_LIGHT = "FFFEF6EC";
const HEADER_TEXT = "FFFFFFFF";
const ALT_ROW = "FFF8FAFC";
const BORDER = "FFE2E8F0";
const TEXT = "FF334155";
const MUTED = "FF64748B";
const WHITE = "FFFFFFFF";

const STATUS_COLORS: Record<string, string> = {
  Pendente: "FFF1F5F9",
  "Em andamento": "FFDBEAFE",
  Concluído: "FFFEF6EC",
  Cancelado: "FFFEE2E2",
};

const PRIORITY_COLORS: Record<string, string> = {
  Alta: "FFFEE2E2",
  Média: "FFFEF3C7",
  Baixa: "FFF1F5F9",
};

function applyBorder(cell: import("exceljs").Cell) {
  cell.border = {
    top: { style: "thin", color: { argb: BORDER } },
    bottom: { style: "thin", color: { argb: BORDER } },
    left: { style: "thin", color: { argb: BORDER } },
    right: { style: "thin", color: { argb: BORDER } },
  };
}

function styleHeaderRow(row: import("exceljs").Row, colCount: number) {
  row.height = 22;
  for (let i = 1; i <= colCount; i++) {
    const cell = row.getCell(i);
    cell.font = { bold: true, color: { argb: HEADER_TEXT }, size: 10, name: "Calibri" };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: BRAND } };
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    applyBorder(cell);
  }
}

function styleDataCell(cell: import("exceljs").Cell, alt: boolean) {
  cell.font = { size: 10, color: { argb: TEXT }, name: "Calibri" };
  cell.alignment = { vertical: "middle", wrapText: true };
  cell.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: alt ? ALT_ROW : WHITE },
  };
  applyBorder(cell);
}

function writeBanner(
  ws: import("exceljs").Worksheet,
  lastCol: string,
  title: string,
  subtitle: string,
) {
  ws.mergeCells(`A1:${lastCol}1`);
  const titleCell = ws.getCell("A1");
  titleCell.value = title;
  titleCell.font = { bold: true, size: 16, color: { argb: HEADER_TEXT }, name: "Calibri" };
  titleCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: BRAND } };
  titleCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  ws.getRow(1).height = 32;

  ws.mergeCells(`A2:${lastCol}2`);
  const subCell = ws.getCell("A2");
  subCell.value = subtitle;
  subCell.font = { size: 11, color: { argb: "FF475569" }, name: "Calibri" };
  subCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: BRAND_LIGHT } };
  subCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  ws.getRow(2).height = 22;
}

function writeSectionLabel(ws: import("exceljs").Worksheet, rowNumber: number, lastCol: string, label: string) {
  ws.mergeCells(`A${rowNumber}:${lastCol}${rowNumber}`);
  const cell = ws.getCell(`A${rowNumber}`);
  cell.value = label;
  cell.font = { bold: true, size: 11, color: { argb: BRAND_DARK }, name: "Calibri" };
  cell.alignment = { vertical: "middle" };
  ws.getRow(rowNumber).height = 20;
}

export async function exportOperationalExcel(
  tasks: Task[],
  metrics: OperationalReportMetrics,
  context: OperationalReportContext,
): Promise<Blob> {
  const ExcelJS = await import("exceljs");
  const wb = new ExcelJS.Workbook();
  wb.creator = context.reporterName;
  wb.created = new Date();
  wb.title = `Report Mensal — ${metrics.periodLabel}`;
  wb.subject = "Relatório mensal de tarefas e horas";

  const monthTasks = metrics.monthTasks;
  const generatedAt = formatReportDate();
  const subtitle = `${context.reporterName}  ·  ${metrics.periodLabel}  ·  gerado em ${generatedAt}`;

  // ── Sheet 1: Resumo ──
  const summary = wb.addWorksheet("Resumo", {
    views: [{ showGridLines: false }],
    pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, paperSize: 9 },
    properties: { defaultColWidth: 16 },
  });

  writeBanner(summary, "F", "Relatório Mensal de Tarefas e Horas", subtitle);

  writeSectionLabel(summary, 4, "B", "Identificação");
  const identity = [
    ["Profissional", context.reporterName],
    ["E-mail", context.reporterEmail],
    ["Período", metrics.periodLabel],
    ["Destinatário", context.managerName || context.managerEmail || "Belas Artes"],
  ];
  identity.forEach((row, idx) => {
    const r = summary.getRow(5 + idx);
    r.getCell(1).value = row[0];
    r.getCell(2).value = row[1];
    styleDataCell(r.getCell(1), idx % 2 === 1);
    styleDataCell(r.getCell(2), idx % 2 === 1);
    r.getCell(1).font = { bold: true, size: 10, color: { argb: MUTED }, name: "Calibri" };
    r.height = 20;
  });

  writeSectionLabel(summary, 10, "B", "Horas do mês");
  const hoursRows: [string, string][] = [
    ["Indicador", "Valor"],
    ...(metrics.hoursSummary.horasContratadas !== undefined
      ? ([
          ["Horas contratadas", `${metrics.hoursSummary.horasContratadas}h`],
          ["Horas feitas", `${metrics.hoursSummary.horasFeitas}h`],
          ["Horas alocadas em tarefas abertas", `${metrics.hoursSummary.horasAlocadas}h`],
          ["Horas comprometidas (feitas + alocadas)", `${metrics.hoursSummary.horasComprometidas}h`],
          ["Horas restantes", `${metrics.hoursSummary.horasRestantes}h`],
          ["Consumo do contrato", `${metrics.hoursSummary.percentual ?? 0}%`],
        ] as [string, string][])
      : ([
          ["Horas feitas", `${metrics.hoursSummary.horasFeitas}h`],
          ["Horas alocadas em tarefas abertas", `${metrics.hoursSummary.horasAlocadas}h`],
          ["Horas comprometidas (feitas + alocadas)", `${metrics.hoursSummary.horasComprometidas}h`],
        ] as [string, string][])),
  ];

  hoursRows.forEach((row, idx) => {
    const r = summary.getRow(11 + idx);
    r.getCell(1).value = row[0];
    r.getCell(2).value = row[1];
    if (idx === 0) {
      styleHeaderRow(r, 2);
    } else {
      styleDataCell(r.getCell(1), idx % 2 === 0);
      styleDataCell(r.getCell(2), idx % 2 === 0);
      r.getCell(2).alignment = { vertical: "middle", horizontal: "center" };
      const isRestantes = row[0] === "Horas restantes";
      const alertColor =
        isRestantes && metrics.hoursSummary.alertLevel === "excedido"
          ? "FFDC2626"
          : isRestantes && metrics.hoursSummary.alertLevel === "atencao"
            ? "FFD97706"
            : BRAND_DARK;
      r.getCell(2).font = { bold: true, size: 10, color: { argb: alertColor }, name: "Calibri" };
    }
    r.height = 20;
  });

  const kpiStart = 11 + hoursRows.length + 1;
  writeSectionLabel(summary, kpiStart, "B", "Tarefas do mês");
  const kpis: [string, string | number][] = [
    ["Indicador", "Valor"],
    ["Total de tarefas", metrics.total],
    ["Concluídas", `${metrics.concluido} (${metrics.taxaConclusao}%)`],
    ["Em andamento", metrics.emAndamento],
    ["Pendentes", metrics.pendente],
    ["Canceladas", metrics.cancelado],
    ["Com impeditivo", metrics.comImpeditivo],
    ["Horas estimadas", `${metrics.totalEstimado}h`],
    ["Horas previstas", `${metrics.totalPrevisto}h`],
  ];
  kpis.forEach((row, idx) => {
    const r = summary.getRow(kpiStart + 1 + idx);
    r.getCell(1).value = row[0];
    r.getCell(2).value = row[1];
    if (idx === 0) {
      styleHeaderRow(r, 2);
    } else {
      styleDataCell(r.getCell(1), idx % 2 === 0);
      styleDataCell(r.getCell(2), idx % 2 === 0);
      r.getCell(2).alignment = { vertical: "middle", horizontal: "center" };
      r.getCell(2).font = { bold: true, size: 10, color: { argb: BRAND_DARK }, name: "Calibri" };
    }
    r.height = 20;
  });

  const noteRow = kpiStart + kpis.length + 2;
  summary.mergeCells(`A${noteRow}:F${noteRow}`);
  const note = summary.getCell(`A${noteRow}`);
  note.value = "Alocadas são as horas previstas de tarefas ainda pendentes ou em andamento, já comprometidas neste mês mesmo sem terem sido concluídas. Este relatório considera apenas o mês de referência.";
  note.font = { size: 9, italic: true, color: { argb: MUTED }, name: "Calibri" };
  note.alignment = { wrapText: true, vertical: "middle" };
  summary.getRow(noteRow).height = 32;

  summary.getColumn(1).width = 42;
  summary.getColumn(2).width = 28;
  summary.getColumn(3).width = 16;
  summary.getColumn(4).width = 16;
  summary.getColumn(5).width = 16;
  summary.getColumn(6).width = 16;

  // ── Sheet 2: Tarefas ──
  const headers = [
    "Título", "Categoria", "Projeto", "Status", "Prioridade",
    "Situação Atual", "Impeditivo", "Prazo", "Entrega", "Conclusão",
    "T.Est (h)", "T.Prev (h)", "Horas", "Progresso (%)",
  ];

  const ws = wb.addWorksheet("Tarefas", {
    views: [{ state: "frozen", ySplit: 4 }],
    pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, paperSize: 9 },
  });
  writeBanner(ws, "N", "Detalhamento das tarefas do mês", subtitle);
  ws.addRow([]);
  ws.addRow(headers);
  styleHeaderRow(ws.getRow(4), headers.length);

  monthTasks.forEach((t, idx) => {
    const statusLabel = STATUS_LABELS[t.status];
    const priorityLabel = PRIORITY_LABELS[t.priority];
    const row = ws.addRow([
      t.title,
      t.category ?? "",
      t.projeto ?? "",
      statusLabel,
      priorityLabel,
      t.situacaoAtual ?? "",
      t.impeditivo ?? "",
      t.dueDate ?? "",
      t.dataEntrega ?? "",
      t.dataConclusao ?? "",
      t.tempoEstimado ?? "",
      t.tempoPrevisto ?? "",
      taskHours(t),
      t.progress,
    ]);

    row.height = 20;
    const alt = idx % 2 === 1;
    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      styleDataCell(cell, alt);
      if (colNumber === 4 && STATUS_COLORS[statusLabel]) {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: STATUS_COLORS[statusLabel] } };
      }
      if (colNumber === 5 && PRIORITY_COLORS[priorityLabel]) {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: PRIORITY_COLORS[priorityLabel] } };
      }
      if (colNumber === 7 && t.impeditivo?.trim()) {
        cell.font = { size: 10, color: { argb: "FFB45309" }, bold: true, name: "Calibri" };
      }
      if (colNumber >= 11) {
        cell.alignment = { vertical: "middle", horizontal: "center" };
      }
    });
  });

  const totalRow = ws.addRow([
    "Total",
    "",
    "",
    `${monthTasks.length} tarefas`,
    "",
    "",
    "",
    "",
    "",
    "",
    metrics.totalEstimado,
    metrics.totalPrevisto,
    metrics.taskHours.reduce((sum, item) => sum + item.horas, 0),
    "",
  ]);
  totalRow.height = 22;
  totalRow.eachCell({ includeEmpty: true }, (cell) => {
    cell.font = { bold: true, size: 10, color: { argb: HEADER_TEXT }, name: "Calibri" };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: BRAND_DARK } };
    cell.alignment = { vertical: "middle", horizontal: "center" };
    applyBorder(cell);
  });
  totalRow.getCell(1).alignment = { vertical: "middle", horizontal: "left" };

  ws.columns = [
    { width: 42 }, { width: 18 }, { width: 20 }, { width: 14 }, { width: 12 },
    { width: 40 }, { width: 32 }, { width: 12 }, { width: 12 }, { width: 12 },
    { width: 11 }, { width: 11 }, { width: 10 }, { width: 13 },
  ];
  ws.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4, column: headers.length } };

  // ── Sheet 3: Por categoria ──
  const wsCat = wb.addWorksheet("Por Categoria", {
    views: [{ state: "frozen", ySplit: 4 }],
    pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, paperSize: 9 },
  });
  writeBanner(wsCat, "G", "Horas e tarefas por categoria", subtitle);
  wsCat.addRow([]);
  const catHeaders = ["Categoria", "Total", "Concluídas", "Em andamento", "Pendentes", "Canceladas", "Horas"];
  wsCat.addRow(catHeaders);
  styleHeaderRow(wsCat.getRow(4), catHeaders.length);

  metrics.categorySummary.forEach((c, idx) => {
    const row = wsCat.addRow([c.name, c.total, c.concluido, c.em_andamento, c.pendente, c.cancelado, c.horas]);
    row.height = 20;
    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      styleDataCell(cell, idx % 2 === 1);
      if (colNumber > 1) cell.alignment = { vertical: "middle", horizontal: "center" };
    });
  });
  wsCat.columns = [
    { width: 28 }, { width: 10 }, { width: 13 }, { width: 15 }, { width: 12 }, { width: 12 }, { width: 10 },
  ];

  // ── Sheet 4: Por tarefa ──
  const wsTaskHours = wb.addWorksheet("Horas por Tarefa", {
    views: [{ state: "frozen", ySplit: 4 }],
    pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, paperSize: 9 },
  });
  writeBanner(wsTaskHours, "D", "Horas por tarefa", subtitle);
  wsTaskHours.addRow([]);
  const taskHourHeaders = ["Tarefa", "Categoria", "Status", "Horas"];
  wsTaskHours.addRow(taskHourHeaders);
  styleHeaderRow(wsTaskHours.getRow(4), taskHourHeaders.length);

  metrics.taskHours.forEach((item, idx) => {
    const statusLabel = STATUS_LABELS[item.status as keyof typeof STATUS_LABELS] ?? item.status;
    const row = wsTaskHours.addRow([item.fullName, item.category, statusLabel, item.horas]);
    row.height = 20;
    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      styleDataCell(cell, idx % 2 === 1);
      if (colNumber === 3 && STATUS_COLORS[statusLabel]) {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: STATUS_COLORS[statusLabel] } };
      }
      if (colNumber === 4) cell.alignment = { vertical: "middle", horizontal: "center" };
    });
  });
  wsTaskHours.columns = [{ width: 48 }, { width: 20 }, { width: 16 }, { width: 10 }];

  // ── Sheet 5: Por Projeto ──
  const wsProj = wb.addWorksheet("Por Projeto", {
    views: [{ state: "frozen", ySplit: 4 }],
    pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, paperSize: 9 },
  });
  writeBanner(wsProj, "D", "Tarefas por projeto", subtitle);
  wsProj.addRow([]);
  const projHeaders = ["Projeto", "Pendente", "Em Andamento", "Concluído"];
  wsProj.addRow(projHeaders);
  styleHeaderRow(wsProj.getRow(4), projHeaders.length);

  metrics.projectSummary.forEach((p, idx) => {
    const row = wsProj.addRow([p.name, p.pendente, p.em_andamento, p.concluido]);
    row.height = 20;
    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      styleDataCell(cell, idx % 2 === 1);
      if (colNumber > 1) cell.alignment = { vertical: "middle", horizontal: "center" };
    });
  });
  wsProj.columns = [{ width: 32 }, { width: 12 }, { width: 16 }, { width: 12 }];

  // ── Sheet 6: Entregas do mês ──
  const wsDone = wb.addWorksheet("Entregas do Mês", {
    views: [{ state: "frozen", ySplit: 4 }],
    pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, paperSize: 9 },
  });
  writeBanner(wsDone, "E", "Tarefas concluídas no mês", subtitle);
  wsDone.addRow([]);
  const doneHeaders = ["Tarefa", "Categoria", "Projeto", "Conclusão", "Horas"];
  wsDone.addRow(doneHeaders);
  styleHeaderRow(wsDone.getRow(4), doneHeaders.length);

  metrics.deliveredThisMonth.forEach((t, idx) => {
    const row = wsDone.addRow([
      t.title,
      t.category ?? "",
      t.projeto ?? "",
      formatShortDate(getTaskDeliveryDate(t)),
      taskHours(t),
    ]);
    row.height = 20;
    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      styleDataCell(cell, idx % 2 === 1);
      if (colNumber === 5) cell.alignment = { vertical: "middle", horizontal: "center" };
    });
  });
  wsDone.columns = [{ width: 42 }, { width: 18 }, { width: 20 }, { width: 14 }, { width: 10 }];

  if (metrics.collaboratorSummary.length > 1) {
    const wsColab = wb.addWorksheet("Por Colaborador", {
      views: [{ state: "frozen", ySplit: 4 }],
    });
    writeBanner(wsColab, "F", "Tarefas por colaborador", subtitle);
    wsColab.addRow([]);
    const colabHeaders = ["Colaborador", "Total", "Concluídas", "Em Andamento", "Pendentes", "Taxa (%)"];
    wsColab.addRow(colabHeaders);
    styleHeaderRow(wsColab.getRow(4), colabHeaders.length);

    metrics.collaboratorSummary.forEach((c, idx) => {
      const taxa = c.total > 0 ? Math.round((c.concluido / c.total) * 100) : 0;
      const row = wsColab.addRow([c.name, c.total, c.concluido, c.em_andamento, c.pendente, taxa]);
      row.height = 20;
      row.eachCell({ includeEmpty: true }, (cell) => styleDataCell(cell, idx % 2 === 1));
    });
    wsColab.columns = [{ width: 24 }, { width: 10 }, { width: 12 }, { width: 14 }, { width: 12 }, { width: 12 }];
  }

  const buffer = await wb.xlsx.writeBuffer();
  return new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}
