/**
 * نسخة الموبايل من دوال جدولة المهام النقية (بدون اعتماديات):
 * حالة الموعد وترتيب لوحة المهام — مطابقة لـ src/lib/work-scheduling.ts في الويب.
 */

export const DAY_MS = 24 * 60 * 60 * 1000;
export const DUE_SOON_WINDOW_MS = 2 * DAY_MS;

export type TaskScheduleState = "done" | "overdue" | "due_soon" | "scheduled" | "upcoming" | "unscheduled";

function isDoneStatus(status?: string | null): boolean {
  const v = (status || "").toLowerCase();
  return v === "done" || v === "completed" || v === "closed";
}

function priorityRank(priority?: string | null): number {
  const v = (priority || "").toLowerCase();
  if (v === "high" || v === "urgent" || v === "critical") return 0;
  if (v === "low") return 2;
  return 1;
}

export function taskScheduleState(
  task: { status?: string | null; dueDate?: string | null; startDate?: string | null },
  now: Date = new Date()
): TaskScheduleState {
  if (isDoneStatus(task.status)) return "done";
  const nowMs = now.getTime();
  const due = task.dueDate ? new Date(task.dueDate).getTime() : NaN;
  if (!Number.isNaN(due)) {
    if (due < nowMs) return "overdue";
    if (due - nowMs <= DUE_SOON_WINDOW_MS) return "due_soon";
    return "scheduled";
  }
  const start = task.startDate ? new Date(task.startDate).getTime() : NaN;
  if (!Number.isNaN(start) && start > nowMs) return "upcoming";
  return "unscheduled";
}

/** المتأخرة ثم الأقرب استحقاقًا ثم الأعلى أولوية؛ والمنجزة في الآخر. */
export function sortTasksForBoard<
  T extends {
    status?: string | null;
    priority?: string | null;
    dueDate?: string | null;
    createdAt?: string | null;
  },
>(tasks: T[]): T[] {
  return [...tasks].sort((a, b) => {
    const aDone = isDoneStatus(a.status);
    const bDone = isDoneStatus(b.status);
    if (aDone !== bDone) return aDone ? 1 : -1;
    if (aDone) {
      const ac = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const bc = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return bc - ac;
    }
    const aDue = a.dueDate ? new Date(a.dueDate).getTime() : NaN;
    const bDue = b.dueDate ? new Date(b.dueDate).getTime() : NaN;
    const aHas = !Number.isNaN(aDue);
    const bHas = !Number.isNaN(bDue);
    if (aHas && bHas && aDue !== bDue) return aDue - bDue;
    if (aHas !== bHas) return aHas ? -1 : 1;
    const pr = priorityRank(a.priority) - priorityRank(b.priority);
    if (pr !== 0) return pr;
    const ast = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const bst = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    return ast - bst;
  });
}
