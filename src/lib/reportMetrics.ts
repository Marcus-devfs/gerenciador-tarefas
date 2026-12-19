import type { Task } from "@/types";

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function taskHours(task: Task): number {
  return round2(task.tempoPrevisto ?? task.tempoEstimado ?? 0);
}

export function buildCollaboratorData(tasks: Task[]) {
  const map = new Map<string, { name: string; pendente: number; em_andamento: number; concluido: number; total: number }>();
  tasks.forEach((t) => {
    if (!map.has(t.assignedUserId)) {
      map.set(t.assignedUserId, { name: t.assignedToName, pendente: 0, em_andamento: 0, concluido: 0, total: 0 });
    }
    const c = map.get(t.assignedUserId)!;
    c.total++;
    if (t.status === "pendente") c.pendente++;
    else if (t.status === "em_andamento") c.em_andamento++;
    else if (t.status === "concluido") c.concluido++;
  });
  return Array.from(map.values()).map(({ name, ...rest }) => ({ name, ...rest }));
}

export function buildProjectData(tasks: Task[]) {
  const map = new Map<string, { pendente: number; em_andamento: number; concluido: number }>();
  tasks.forEach((t) => {
    const key = t.projeto || "Sem projeto";
    if (!map.has(key)) map.set(key, { pendente: 0, em_andamento: 0, concluido: 0 });
    const p = map.get(key)!;
    if (t.status !== "cancelado") p[t.status as keyof typeof p]++;
  });
  return Array.from(map.entries()).map(([name, v]) => ({ name, ...v }));
}

export function buildCategoryData(tasks: Task[]) {
  const map = new Map<string, {
    pendente: number;
    em_andamento: number;
    concluido: number;
    cancelado: number;
    total: number;
    horas: number;
  }>();

  tasks.forEach((t) => {
    const key = t.category?.trim() || "Sem categoria";
    if (!map.has(key)) {
      map.set(key, { pendente: 0, em_andamento: 0, concluido: 0, cancelado: 0, total: 0, horas: 0 });
    }
    const c = map.get(key)!;
    c.total++;
    if (t.status === "pendente") c.pendente++;
    else if (t.status === "em_andamento") c.em_andamento++;
    else if (t.status === "concluido") c.concluido++;
    else if (t.status === "cancelado") c.cancelado++;
    if (t.status !== "cancelado") c.horas = round2(c.horas + taskHours(t));
  });

  return Array.from(map.entries())
    .map(([name, v]) => ({ name, ...v }))
    .sort((a, b) => b.horas - a.horas || b.total - a.total);
}

export function buildTaskHoursData(tasks: Task[]) {
  return tasks
    .filter((t) => t.status !== "cancelado")
    .map((t) => ({
      name: t.title.length > 32 ? `${t.title.slice(0, 32)}…` : t.title,
      fullName: t.title,
      horas: taskHours(t),
      status: t.status,
      category: t.category?.trim() || "Sem categoria",
    }))
    .sort((a, b) => b.horas - a.horas || a.fullName.localeCompare(b.fullName, "pt-BR"));
}
