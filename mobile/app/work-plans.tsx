import { useEffect, useState } from "react";
import { View, Text, ScrollView, TouchableOpacity, ActivityIndicator, Alert } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { COLORS } from "../constants/colors";
import { apiFetch } from "../lib/api";
import { useI18n } from "../lib/i18n-context";
import { formatMobileDigits } from "../lib/prayers";
import { sortTasksForBoard, taskScheduleState, type TaskScheduleState } from "../lib/work-scheduling";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useWindowDimensions } from "react-native";

interface Department {
  id: string;
  slug: string;
  nameAr: string;
  nameNl: string;
  nameEn: string;
  _count?: { users: number; workPlans: number; posts: number };
}

interface WorkPlan {
  id: string;
  departmentId: string;
  title: string;
  description?: string | null;
  status: string;
  startDate?: string | null;
  endDate?: string | null;
  department?: Department | null;
}

interface TaskItem {
  id: string;
  planId?: string | null;
  title: string;
  description?: string | null;
  status: string;
  priority: string;
  startDate?: string | null;
  dueDate?: string | null;
  recurrence?: string | null;
  createdAt?: string | null;
  assignee?: { id: string; name?: string | null } | null;
  assignment?: { id: string; position?: string | null; title?: string | null } | null;
  plan?: { id: string; title: string } | null;
}

const RECURRENCE_KEYS = ["daily", "weekly", "biweekly", "monthly"];
const SCHEDULE_COLORS: Record<TaskScheduleState, string> = {
  done: COLORS.textSecondary,
  overdue: "#b42318",
  due_soon: "#b45309",
  scheduled: COLORS.primary,
  upcoming: COLORS.textSecondary,
  unscheduled: COLORS.textSecondary,
};

export default function WorkPlansMobileScreen() {
  const { t, locale, isRTL } = useI18n();
  const [departments, setDepartments] = useState<Department[]>([]);
  const [plans, setPlans] = useState<WorkPlan[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [selectedDept, setSelectedDept] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const isTablet = width >= 768;

  useEffect(() => {
    void loadAll();
  }, [selectedDept]);

  async function loadAll() {
    try {
      setLoading(true);
      const [dRes, pRes, tRes] = await Promise.all([
        apiFetch("/api/organization/units"),
        apiFetch(selectedDept ? `/api/work-plans?departmentId=${encodeURIComponent(selectedDept)}` : "/api/work-plans"),
        apiFetch("/api/tasks"),
      ]);
      setDepartments((dRes.units || []).map((u: any) => ({
        id: u.id,
        slug: u.code,
        nameAr: u.nameAr,
        nameNl: u.nameNl ?? "",
        nameEn: u.nameEn ?? "",
        _count: { users: u.counts?.people ?? 0, workPlans: u.counts?.activeWorkPlans ?? 0, posts: u.counts?.openTasks ?? 0 },
      })));
      setPlans(pRes.plans || []);
      setTasks(Array.isArray(tRes) ? tRes : tRes.tasks || []);
    } catch (e: any) {
      Alert.alert(t("common.error"), e?.message || t("dashboardV2.error"));
    } finally {
      setLoading(false);
    }
  }

  async function advanceTaskStatus(task: TaskItem) {
    const order = ["todo", "in_progress", "review"];
    const current = order.indexOf(task.status);
    const next = current >= 0 && current < order.length - 1 ? order[current + 1] : "review";
    if (next === task.status) return;
    try {
      setBusyId(task.id);
      await apiFetch("/tasks", {
        method: "PATCH",
        body: JSON.stringify({ id: task.id, status: next }),
      });
      await loadAll();
    } catch (e: any) {
      Alert.alert(t("common.error"), e?.message || t("dashboardV2.saveFailed"));
    } finally {
      setBusyId(null);
    }
  }

  const fmt = (val: string | number) => formatMobileDigits(String(val), locale);
  const deptName = (d?: { nameAr: string; nameNl: string; nameEn: string } | null) =>
    !d ? "" : locale === "nl" ? d.nameNl : locale === "en" ? d.nameEn : d.nameAr;
  const hasArabic = (text: string) => /[\u0600-\u06FF]/.test(text);
  const assigneeName = (task: TaskItem) => {
    const raw = task.assignment?.title || task.assignee?.name || task.assignment?.position || "";
    if (!raw) return "";
    if (locale !== "ar" && hasArabic(raw)) return "";
    return raw;
  };
  const sortedTasks = sortTasksForBoard(tasks);

  if (loading) {
    return <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 48 }} />;
  }

  const cardWidth = isTablet ? width * 0.48 : width * 0.92;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: COLORS.background }}>
      <ScrollView style={{ flex: 1, backgroundColor: COLORS.background }} contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: insets.bottom + 24 }}>
        <View style={{ backgroundColor: "#113d22", borderRadius: 20, padding: 16 }}>
          <Text style={{ fontSize: 18, fontWeight: "bold", color: "#fff", textAlign: isRTL ? "right" : "left" }}>
            {t("dashboardV2.pages.workPlans.title")}
          </Text>
          <Text style={{ fontSize: 12, color: "rgba(255,255,255,0.8)", marginTop: 4, textAlign: isRTL ? "right" : "left" }}>
            {t("dashboardV2.pages.workPlans.note")}
          </Text>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8, flexDirection: isRTL ? "row-reverse" : "row" }}
        >
          <TouchableOpacity
            onPress={() => setSelectedDept("")}
            style={{
              paddingHorizontal: 14,
              paddingVertical: 8,
              borderRadius: 16,
              backgroundColor: selectedDept === "" ? COLORS.primary : COLORS.card,
              borderWidth: 1,
              borderColor: COLORS.border,
            }}
          >
            <Text style={{ color: selectedDept === "" ? "#fff" : COLORS.text, fontSize: 12, fontWeight: "600" }}>
              {t("dashboardV2.org.fields.allDepartments")}
            </Text>
          </TouchableOpacity>
          {departments.map((d) => {
            const active = selectedDept === d.id;
            return (
              <TouchableOpacity
                key={d.id}
                onPress={() => setSelectedDept(d.id)}
                style={{
                  paddingHorizontal: 14,
                  paddingVertical: 8,
                  borderRadius: 16,
                  backgroundColor: active ? COLORS.primary : COLORS.card,
                  borderWidth: 1,
                  borderColor: COLORS.border,
                }}
              >
                <Text style={{ color: active ? "#fff" : COLORS.text, fontSize: 12, fontWeight: "600" }}>
                  {deptName(d)} ({fmt(d._count?.workPlans ?? 0)})
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <View style={{ gap: 10 }}>
          {plans.length === 0 ? (
            <Text style={{ textAlign: "center", color: COLORS.textSecondary, paddingVertical: 16 }}>
              {t("dashboardV2.pages.workPlans.empty")}
            </Text>
          ) : (
            plans.map((plan) => (
              <View
                key={plan.id}
                style={{
                  width: cardWidth,
                  backgroundColor: COLORS.card,
                  borderRadius: 16,
                  padding: 14,
                  borderWidth: 1,
                  borderColor: COLORS.border,
                }}
              >
                <View style={{ flexDirection: isRTL ? "row-reverse" : "row", justifyContent: "space-between", alignItems: "center" }}>
                  <Text style={{ fontSize: 15, fontWeight: "bold", color: COLORS.text, flex: 1, textAlign: isRTL ? "right" : "left" }}>
                    {plan.title}
                  </Text>
                  <Text style={{ fontSize: 11, fontWeight: "bold", color: COLORS.primary }}>
                    {t(`dashboardV2.org.planStatuses.${plan.status}`)}
                  </Text>
                </View>
                {plan.department && (
                  <Text style={{ fontSize: 12, color: COLORS.accent, marginTop: 4, textAlign: isRTL ? "right" : "left" }}>
                    {deptName(plan.department)}
                  </Text>
                )}
                {plan.description ? (
                  <Text style={{ fontSize: 12, color: COLORS.textSecondary, marginTop: 6, textAlign: isRTL ? "right" : "left" }}>
                    {plan.description}
                  </Text>
                ) : null}
              </View>
            ))
          )}
        </View>

        <View style={{ gap: 10 }}>
          <Text style={{ fontSize: 16, fontWeight: "bold", color: COLORS.text, textAlign: isRTL ? "right" : "left" }}>
            {t("dashboardV2.nav.tasks")} ({fmt(tasks.length)})
          </Text>
          {sortedTasks.map((task) => {
            const scheduleState = taskScheduleState(task);
            const recurrenceKey = task.recurrence && RECURRENCE_KEYS.includes(task.recurrence) ? task.recurrence : null;
            const person = assigneeName(task);
            return (
              <View
                key={task.id}
                style={{
                  width: cardWidth,
                  backgroundColor: COLORS.card,
                  borderRadius: 16,
                  padding: 14,
                  borderWidth: 1,
                  borderColor: COLORS.border,
                  gap: 6,
                }}
              >
                <View style={{ flexDirection: isRTL ? "row-reverse" : "row", justifyContent: "space-between", alignItems: "center" }}>
                  <Text style={{ fontSize: 14, fontWeight: "bold", color: COLORS.text, flex: 1, textAlign: isRTL ? "right" : "left" }}>
                    {task.title}
                  </Text>
                  <Text style={{ fontSize: 11, color: COLORS.primary, fontWeight: "bold" }}>
                    {t(`dashboardV2.org.taskStatuses.${task.status}`)}
                  </Text>
                </View>
                {task.plan && (
                  <Text style={{ fontSize: 11, color: COLORS.accent, textAlign: isRTL ? "right" : "left" }}>
                    {task.plan.title}
                  </Text>
                )}
                <View style={{ flexDirection: isRTL ? "row-reverse" : "row", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
                  {scheduleState !== "done" && (
                    <Text style={{ fontSize: 10, fontWeight: "bold", color: SCHEDULE_COLORS[scheduleState] }}>
                      {t(`dashboardV2.pages.tasks.schedule.${scheduleState === "due_soon" ? "dueSoon" : scheduleState}`)}
                    </Text>
                  )}
                  {task.dueDate && (
                    <Text style={{ fontSize: 10, color: COLORS.textSecondary }}>
                      {fmt(task.dueDate.slice(0, 10))}
                    </Text>
                  )}
                  {recurrenceKey && (
                    <Text style={{ fontSize: 10, fontWeight: "bold", color: COLORS.primary }}>
                      {t(`dashboardV2.pages.tasks.recurrences.${recurrenceKey}`)}
                    </Text>
                  )}
                </View>
                {person ? (
                  <Text style={{ fontSize: 11, fontWeight: "bold", color: COLORS.textSecondary, textAlign: isRTL ? "right" : "left" }}>
                    {t("dashboardV2.pages.tasks.assignedToLabel")}: {person}
                  </Text>
                ) : null}
                {task.status !== "done" && task.status !== "review" && (
                  <TouchableOpacity
                    disabled={busyId === task.id}
                    onPress={() => void advanceTaskStatus(task)}
                    style={{
                      marginTop: 4,
                      alignSelf: isRTL ? "flex-end" : "flex-start",
                      flexDirection: isRTL ? "row-reverse" : "row",
                      alignItems: "center",
                      gap: 6,
                      backgroundColor: COLORS.primary,
                      paddingHorizontal: 12,
                      paddingVertical: 6,
                      borderRadius: 10,
                    }}
                  >
                    <Ionicons name="checkmark-circle-outline" size={14} color="#fff" />
                    <Text style={{ color: "#fff", fontSize: 11, fontWeight: "bold" }}>
                      {task.status === "todo" ? t("dashboardV2.org.taskStatuses.in_progress") : t("dashboardV2.org.taskStatuses.review")}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            );
          })}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
