/**
 * جدولة الأعمال وتوزيع المسؤوليات — دوال نقية بلا اعتماد على قاعدة البيانات أو Prisma.
 * تُستخدم من مسارات الخادم (tasks / work-plans / cron / workload) ومن واجهات العميل (ويب + موبايل).
 */

export const DAY_MS = 24 * 60 * 60 * 1000;
/** نافذة «تسليم قريب»: أي مهمة يستحق تسليمها خلال ٤٨ ساعة أو أقل. */
export const DUE_SOON_WINDOW_MS = 2 * DAY_MS;
/** نافذة قياس «المنجز حديثًا» في توزيع الأحمال: ٣٠ يومًا. */
export const DONE_WINDOW_MS = 30 * DAY_MS;

export const TASK_PRIORITIES = ["low", "medium", "high"] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const TASK_RECURRENCES = ["none", "daily", "weekly", "biweekly", "monthly"] as const;
export type TaskRecurrence = (typeof TASK_RECURRENCES)[number];

/** عدد الأيام بين كل تكرارين. */
export const RECURRENCE_DAYS: Record<Exclude<TaskRecurrence, "none">, number> = {
  daily: 1,
  weekly: 7,
  biweekly: 14,
  monthly: 30,
};

// ───────────────────────────── القيم والتطبيع ─────────────────────────────

export function isTaskPriority(value: unknown): value is TaskPriority {
  return typeof value === "string" && (TASK_PRIORITIES as readonly string[]).includes(value);
}

/** يحوّل الأولوية إلى إحدى القيم الثلاث المعتمدة (urgent/critical ⇒ high). */
export function normalizePriority(value: unknown): TaskPriority {
  if (typeof value !== "string") return "medium";
  const v = value.trim().toLowerCase();
  if (v === "high" || v === "urgent" || v === "critical") return "high";
  if (v === "low") return "low";
  return "medium";
}

export function isTaskRecurrence(value: unknown): value is TaskRecurrence {
  return typeof value === "string" && (TASK_RECURRENCES as readonly string[]).includes(value);
}

export function normalizeRecurrence(value: unknown): TaskRecurrence {
  return isTaskRecurrence(value) ? value : "none";
}

export type NormalizedTaskStatus = "todo" | "in_progress" | "review" | "done";

export function normalizeTaskStatusValue(status?: string | null): NormalizedTaskStatus {
  const v = (status || "").toLowerCase();
  if (v === "in_progress" || v === "doing") return "in_progress";
  if (v === "review") return "review";
  if (v === "done" || v === "completed" || v === "closed") return "done";
  return "todo";
}

export function isDoneStatus(status?: string | null): boolean {
  return normalizeTaskStatusValue(status) === "done";
}

/**
 * يقرأ مدخل تاريخ من جسم الطلب: undefined/null/"" ⇒ null صالح،
 * أي قيمة غير قابلة للتحويل إلى تاريخ ⇒ { valid:false }.
 */
export function parseDateInput(value: unknown): { valid: boolean; date: Date | null } {
  if (value === undefined || value === null || value === "") return { valid: true, date: null };
  const date = value instanceof Date ? new Date(value.getTime()) : new Date(String(value));
  if (Number.isNaN(date.getTime())) return { valid: false, date: null };
  return { valid: true, date };
}

// ───────────────────────────── حالة الجدولة ─────────────────────────────

export type TaskScheduleState = "done" | "overdue" | "due_soon" | "scheduled" | "upcoming" | "unscheduled";

export type ScheduleLike = {
  status?: string | null;
  dueDate?: Date | string | null;
  startDate?: Date | string | null;
};

/**
 * حالة الموعد لمهمة:
 * - done: منجزة
 * - overdue: تجاوزت تاريخ الاستحقاق
 * - due_soon: يستحق خلال ٤٨ ساعة
 * - scheduled: لها موعد أبعد من ذلك
 * - upcoming: بلا موعد استحقاق لكن تاريخ بدئها في المستقبل
 * - unscheduled: بلا أي تاريخ
 */
export function taskScheduleState(task: ScheduleLike, now: Date = new Date()): TaskScheduleState {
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

export function isTaskOverdue(task: ScheduleLike, now: Date = new Date()): boolean {
  return taskScheduleState(task, now) === "overdue";
}

export function priorityRank(priority?: string | null): number {
  const p = normalizePriority(priority);
  return p === "high" ? 0 : p === "medium" ? 1 : 2;
}

/**
 * ترتيب مهام لوحة العمل:
 * - غير المنجزة قبل المنجزة
 * - الأقرب استحقاقًا أولاً (فتظهر المتأخرة ثم القريبة تلقائيًا)، وبلا موعد في الآخر
 * - ثم الأولوية (عالية ← منخفضة)
 * - ثم الأقدم إنشاءً
 */
export function sortTasksForBoard<
  T extends {
    status?: string | null;
    priority?: string | null;
    dueDate?: Date | string | null;
    createdAt?: Date | string | null;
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

// ───────────────────────────── التحقق من الجدولة ─────────────────────────────

export type TaskScheduleInput = {
  startDate?: Date | null;
  dueDate?: Date | null;
  recurrence?: TaskRecurrence | string | null;
  recurrenceUntil?: Date | null;
};

/**
 * يتحقق من اتساق تواريخ المهمة وتكرارها. يعيد رمز الخطأ أو null إذا كان المدخل صالحًا.
 */
export function validateTaskSchedule(input: TaskScheduleInput): string | null {
  const startDate = input.startDate ?? null;
  const dueDate = input.dueDate ?? null;
  const recurrence = normalizeRecurrence(input.recurrence);
  const recurrenceUntil = input.recurrenceUntil ?? null;

  if (startDate && dueDate && startDate.getTime() > dueDate.getTime()) return "due_before_start";
  if (recurrence !== "none" && !startDate && !dueDate) return "recurrence_needs_date";
  if (recurrenceUntil) {
    const anchor = dueDate ?? startDate;
    if (!anchor) return "recurrence_until_without_date";
    if (recurrenceUntil.getTime() < anchor.getTime()) return "recurrence_until_before_due";
  }
  return null;
}

// ───────────────────────────── التكرار ─────────────────────────────

export type RecurrenceAnchor = {
  startDate?: Date | null;
  dueDate?: Date | null;
  recurrence?: string | null;
  recurrenceUntil?: Date | null;
};

/**
 * يحسب موعد التكرار التالي بعد لحظة `after`:
 * - يزيح تاريخ الاستحقاق (وتاريخ البدء إن وُجد) بمضاعفات الفاصل الزمني حتى يصبح الموعد في المستقبل.
 * - يعيد null إذا لم يكن هناك تكرار، أو لا يوجد أي تاريخ مرجعي، أو تجاوزنا `recurrenceUntil`.
 */
export function nextOccurrence(
  after: Date,
  task: RecurrenceAnchor
): { startDate: Date | null; dueDate: Date | null } | null {
  const recurrence = normalizeRecurrence(task.recurrence);
  if (recurrence === "none") return null;

  const start = task.startDate ?? null;
  const due = task.dueDate ?? null;
  const anchor = due ?? start;
  if (!anchor) return null;

  const intervalMs = RECURRENCE_DAYS[recurrence] * DAY_MS;
  const diff = after.getTime() - anchor.getTime();
  const steps = Math.max(1, Math.floor(diff / intervalMs) + 1);
  const shift = intervalMs * steps;

  const nextDue = due ? new Date(due.getTime() + shift) : null;
  const nextStart = start ? new Date(start.getTime() + shift) : null;
  const candidate = nextDue ?? nextStart;
  if (!candidate) return null;

  if (task.recurrenceUntil && candidate.getTime() > task.recurrenceUntil.getTime()) return null;
  return { startDate: nextStart, dueDate: nextDue };
}

// ───────────────────────────── توزيع الأحمال والمسؤوليات ─────────────────────────────

export type TaskLoadRow = {
  id?: string;
  status?: string | null;
  dueDate?: Date | string | null;
  assignedTo?: string | null;
  assignmentId?: string | null;
  updatedAt?: Date | string | null;
};

export type LoadCounts = {
  open: number;
  inProgress: number;
  review: number;
  overdue: number;
  doneLast30: number;
};

export function emptyLoadCounts(): LoadCounts {
  return { open: 0, inProgress: 0, review: 0, overdue: 0, doneLast30: 0 };
}

/** يضيف مهمة إلى عدّاد حمل شخص/وحدة (لا يعتبر المهام المنجزة ضمن المفتوح). */
export function addTaskToLoad(counts: LoadCounts, task: TaskLoadRow, now: Date = new Date()): void {
  const status = normalizeTaskStatusValue(task.status);
  if (status === "done") {
    const t = task.updatedAt ? new Date(task.updatedAt).getTime() : NaN;
    if (!Number.isNaN(t) && now.getTime() - t <= DONE_WINDOW_MS) counts.doneLast30 += 1;
    return;
  }
  counts.open += 1;
  if (status === "in_progress") counts.inProgress += 1;
  if (status === "review") counts.review += 1;
  const due = task.dueDate ? new Date(task.dueDate).getTime() : NaN;
  if (!Number.isNaN(due) && due < now.getTime()) counts.overdue += 1;
}

/**
 * درجة الحمل لترتيب المعيّنين: كل مهمة متأخرة تُوزن ٣ أضعاف المهمة المفتوحة العادية.
 */
export function workloadScore(counts: LoadCounts): number {
  return counts.overdue * 3 + counts.open;
}

/**
 * يختار الأخف حملاً بين المعيّنين:
 * 1) أقل درجة حمل (متأخرة×٣ + مفتوحة)
 * 2) عند التساوي: الأكثر إنجازًا خلال ٣٠ يومًا
 * 3) ثم أبجديًا بمعرّف التعيين لضمان نتيجة حتمية
 */
export function pickLeastLoaded<T extends { assignmentId: string; load: LoadCounts }>(people: T[]): T | null {
  if (people.length === 0) return null;
  return [...people].sort((a, b) => {
    const sa = workloadScore(a.load);
    const sb = workloadScore(b.load);
    if (sa !== sb) return sa - sb;
    if (a.load.doneLast30 !== b.load.doneLast30) return b.load.doneLast30 - a.load.doneLast30;
    return a.assignmentId.localeCompare(b.assignmentId);
  })[0];
}
