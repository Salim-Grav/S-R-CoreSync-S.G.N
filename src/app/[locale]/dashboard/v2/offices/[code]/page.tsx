"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter, usePathname } from "next/navigation";
import { V2Shell } from "@/components/dashboard/v2-shell";
import { V2Intro, V2Message, V2Panel, V2Pill, V2Table } from "@/components/dashboard/v2-ui";
import {
    V2Dialog, V2Field, V2FormActions, V2FormError, V2IconButton, V2PrimaryButton,
    v2Api, v2InputClass,
} from "@/components/dashboard/v2-form";
import { Plus, ClipboardList, CheckCircle2, User, UserPlus, Mail, Phone, Clock, ShieldAlert, RefreshCw, Download, FileText, Link, ExternalLink } from "lucide-react";

type TabKey = "workPlan" | "tasks" | "volunteers" | "socialPosts";

type OfficeUnit = {
    id: string;
    code: string;
    kind: string;
    nameAr: string;
    nameNl: string | null;
    nameEn: string | null;
    descriptionAr: string;
    subCommittees: string[];
    subTabs: string[];
    icon: string | null;
    displayOrder: number;
    departmentId: string | null;
    isActive: boolean;
};

type WorkPlanItem = {
    id: string;
    title: string;
    status: string;
    departmentId: string | null;
    unitId: string | null;
    createdBy: { id: string; name: string | null; email: string | null } | null;
    createdAt: string;
    progress?: number;
    taskCount?: number;
    completedTaskCount?: number;
    slaStatus?: string | null;
    overdueTaskCount?: number;
};

type OfficeTask = {
    id: string;
    title: string;
    status: string;
    priority: string;
    dueDate: string | null;
    assignedTo: string | null;
    assigneeName: string | null;
    unitId: string | null;
    createdAt: string;
};

type VolunteerItem = {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    status: string;
    skills: string | null;
    createdAt: string;
    contractUrl?: string | null;
};

type VolunteerRequestItem = {
    id: string;
    fullName: string;
    email: string;
    phone: string | null;
    proposedRole: string;
    status: string;
    techNotes: string | null;
    boardNotes: string | null;
    createdAt: string;
    requestedBy: { id: string; name: string | null; email: string | null } | null;
};

type SocialPostItem = {
    id: string;
    title: string;
    content: string;
    imageUrl: string | null;
    videoUrl: string | null;
    platforms: string[];
    status: string;
    authorId: string | null;
    authorName: string | null;
    approvedById: string | null;
    approvedByName: string | null;
    boardNote: string | null;
    publishedAt: string | null;
    publishedUrl: string | null;
    locale: string;
    createdAt: string;
    updatedAt: string;
};

type OfficeReport = {
    unitId: string;
    generatedAt: string;
    plans: {
        total: number;
        byStatus: Record<string, number>;
    };
    tasks: {
        total: number;
        completed: number;
        overdue: number;
        completionPercent: number;
    };
    volunteerRequests: {
        total: number;
        byStatus: Record<string, number>;
    };
    volunteers: {
        active: number;
    };
    contracts: {
        total: number;
        byStatus: Record<string, number>;
    };
};

function unitTitle(unit: OfficeUnit, locale: string) {
    if (locale === "nl") return unit.nameNl || unit.nameAr;
    if (locale === "en") return unit.nameEn || unit.nameAr;
    return unit.nameAr;
}

const TABS: { key: TabKey; label: string; icon: typeof User }[] = [
    { key: "workPlan", label: "Work Plan", icon: ClipboardList },
    { key: "tasks", label: "Office Tasks", icon: CheckCircle2 },
    { key: "volunteers", label: "Office Volunteers", icon: User },
    { key: "socialPosts", label: "Social Posts", icon: FileText },
];

function statusPill(status: string, t: (key: string, vars?: Record<string, string>) => string) {
    const map: Record<string, { tone: "good" | "warn" | "bad" | "neutral"; label: string }> = {
        PENDING_TECH: { tone: "neutral", label: t("statusPendingTech") },
        PENDING_BOARD: { tone: "neutral", label: t("statusPendingBoard") },
        APPROVED: { tone: "good", label: t("statusApproved") },
        REJECTED: { tone: "bad", label: t("statusRejected") },
        todo: { tone: "neutral", label: t("statusTodo") },
        in_progress: { tone: "neutral", label: t("statusInProgress") },
        done: { tone: "good", label: t("statusDone") },
        approved: { tone: "good", label: t("statusApproved") },
        new: { tone: "neutral", label: t("statusNew") },
    };
    const m = map[status] || { tone: "neutral", label: status };
    return <V2Pill tone={m.tone}>{m.label}</V2Pill>;
}

export default function OfficeWorkspacePage() {
    const t = useTranslations("dashboardV2");
    const tp = useTranslations("dashboardV2.pages.offices");
    const locale = useLocale();
    const router = useRouter();
    const pathname = usePathname();

    // استخراج code من المسار: /[locale]/dashboard/v2/offices/[code]
    const codeSegments = pathname.split("/");
    const code = codeSegments[codeSegments.length - 1] || "";

    const [office, setOffice] = useState<OfficeUnit | null>(null);
    const [activeTab, setActiveTab] = useState<TabKey>("workPlan");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    // Work Plan
    const [workPlans, setWorkPlans] = useState<WorkPlanItem[]>([]);
    const [workPlanLoading, setWorkPlanLoading] = useState(false);
    const [createPlanOpen, setCreatePlanOpen] = useState(false);
    const [planForm, setPlanForm] = useState({ title: "", description: "" });

    // Tasks
    const [tasks, setTasks] = useState<OfficeTask[]>([]);
    const [tasksLoading, setTasksLoading] = useState(false);

    // Volunteers
    const [volunteers, setVolunteers] = useState<VolunteerItem[]>([]);
    const [volunteersLoading, setVolunteersLoading] = useState(false);
    const [volunteerRequests, setVolunteerRequests] = useState<VolunteerRequestItem[]>([]);
    const [requestsLoading, setRequestsLoading] = useState(false);
    const [createRequestOpen, setCreateRequestOpen] = useState(false);
    const [requestForm, setRequestForm] = useState({ fullName: "", email: "", phone: "", proposedRole: "", notes: "" });

    // Office Performance Report
    const [report, setReport] = useState<OfficeReport | null>(null);
    const [reportLoading, setReportLoading] = useState(false);
    const [exportOpen, setExportOpen] = useState(false);

    // Social Posts
    const [socialPosts, setSocialPosts] = useState<SocialPostItem[]>([]);
    const [socialPostsLoading, setSocialPostsLoading] = useState(false);
    const [createPostOpen, setCreatePostOpen] = useState(false);
    const [postForm, setPostForm] = useState({
        title: "",
        content: "",
        imageUrl: "",
        videoUrl: "",
        platforms: ["facebook", "instagram", "twitter"],
    });
    const [reviewOpen, setReviewOpen] = useState<SocialPostItem | null>(null);
    const [reviewAction, setReviewAction] = useState<"approve" | "request_changes" | "publish" | "fail">("approve");
    const [reviewNote, setReviewNote] = useState("");

    const loadOffice = useCallback(async () => {
        if (!code) return;
        try {
            const data = await v2Api<{ units: OfficeUnit[] }>(`/api/organization/units?code=${encodeURIComponent(code)}`);
            const units: OfficeUnit[] = (data as any)?.units || [];
            const found = units.find((u) => u.code === code);
            if (!found) {
                setError(t("officeNotFound"));
                return;
            }
            setOffice(found);
        } catch (err: any) {
            setError(err.message || t("failedToLoadOffice"));
        } finally {
            setLoading(false);
        }
    }, [code]);

    const loadWorkPlans = useCallback(async () => {
        if (!office) return;
        setWorkPlanLoading(true);
        try {
            const data = await v2Api<{ plans: WorkPlanItem[] }>(
                `/api/work-plans?unitId=${encodeURIComponent(office.id)}`
            );
            setWorkPlans((data as any)?.plans || []);
        } catch {
            setWorkPlans([]);
        } finally {
            setWorkPlanLoading(false);
        }
    }, [office]);

    const loadTasks = useCallback(async () => {
        if (!office) return;
        setTasksLoading(true);
        try {
            const data = await v2Api<{ tasks: OfficeTask[] }>(
                `/api/tasks?unitId=${encodeURIComponent(office.id)}`
            );
            setTasks((data as any)?.tasks || []);
        } catch {
            setTasks([]);
        } finally {
            setTasksLoading(false);
        }
    }, [office]);

    const loadVolunteers = useCallback(async () => {
        if (!office) return;
        setVolunteersLoading(true);
        try {
            const data = await v2Api<{ volunteers: VolunteerItem[] }>(
                `/api/volunteer?unitId=${encodeURIComponent(office.id)}&status=approved`
            );
            setVolunteers((data as any)?.volunteers || []);
        } catch {
            setVolunteers([]);
        } finally {
            setVolunteersLoading(false);
        }
    }, [office]);

    const loadVolunteerRequests = useCallback(async () => {
        if (!office) return;
        setRequestsLoading(true);
        try {
            const data = await v2Api<{ requests: VolunteerRequestItem[] }>(
                `/api/volunteer-requests?unitId=${encodeURIComponent(office.id)}`
            );
            setVolunteerRequests((data as any)?.requests || []);
        } catch {
            setVolunteerRequests([]);
        } finally {
            setRequestsLoading(false);
        }
    }, [office]);

    const loadReport = useCallback(async () => {
        if (!office) return;
        setReportLoading(true);
        try {
            const data = await v2Api<OfficeReport>(
                `/api/reports/office-performance?unitId=${encodeURIComponent(office.id)}`
            );
            setReport(data as any);
        } catch {
            setReport(null);
        } finally {
            setReportLoading(false);
        }
    }, [office]);

    const loadSocialPosts = useCallback(async () => {
        if (!office) return;
        setSocialPostsLoading(true);
        try {
            const data = await v2Api<{ posts: SocialPostItem[]; total: number }>(
                `/api/social-posts?locale=${encodeURIComponent(locale)}&limit=100`
            );
            setSocialPosts((data as any)?.posts || []);
        } catch {
            setSocialPosts([]);
        } finally {
            setSocialPostsLoading(false);
        }
    }, [office, locale]);

    useEffect(() => {
        loadOffice();
    }, [loadOffice]);

    useEffect(() => {
        if (office) {
            loadWorkPlans();
            loadTasks();
            loadVolunteers();
            loadVolunteerRequests();
            loadReport();
            loadSocialPosts();
        }
    }, [office, loadWorkPlans, loadTasks, loadVolunteers, loadVolunteerRequests, loadReport, loadSocialPosts]);

    if (loading) {
        return (
            <V2Shell active="/dashboard/v2/organization" section={t("breadcrumbOrganization")}>
                <V2Intro title={t("loading")} note="" />
            </V2Shell>
        );
    }

    if (error || !office) {
        return (
            <V2Shell active={`/dashboard/v2/offices/${code}`} section={t("breadcrumbOrganization")}>
                <V2Message text={error || t("officeNotFound")} error={Boolean(error)} />
            </V2Shell>
        );
    }

    const dateLocale = locale === "ar" ? "ar-SA-u-nu-latn" : locale === "nl" ? "nl-NL" : "en-US";

    return (
        <V2Shell active={`/dashboard/v2/offices/${code}`} section={t("breadcrumbOrganization")}>
            <V2Intro
                title={unitTitle(office, locale)}
                note={office.descriptionAr}
            >
                <div className="flex flex-wrap gap-2 mb-4">
                    {office.subTabs.map((tab) => (
                        <span key={tab} className="rounded-lg bg-[#eef2f7] px-2 py-1 text-[10px] font-bold text-[#1a5632]">
                            {tab}
                        </span>
                    ))}
                </div>
            </V2Intro>

            <div className="space-y-4">
                {/* التبويبات */}
                <div className="flex gap-1 border-b border-[#e6ddc9] pb-2">
                    {TABS.map((tab) => (
                        <button
                            key={tab.key}
                            type="button"
                            onClick={() => setActiveTab(tab.key)}
                            className={`-mb-2 border-b-2 px-3 py-2 text-xs font-bold transition-colors ${activeTab === tab.key
                                ? "border-[#123b24] text-[#123b24]"
                                : "border-transparent text-[#6f7a70] hover:border-[#f0ead9]"
                                }`}
                        >
                            <tab.icon size={14} className="mr-1.5" />
                            {tab.label}
                        </button>
                    ))}
                </div>

                {/* التبويب 1: خطة العمل */}
                {activeTab === "workPlan" && (
                    <V2Panel title={tp("workPlanTitle")} note={tp("workPlanNote")}>
                        <div className="flex items-center justify-between gap-2 mb-3">
                            <V2PrimaryButton
                                label={tp("createDraft")}
                                onClick={() => setCreatePlanOpen(true)}
                                children={<Plus size={14} />}
                            />
                            {workPlanLoading && <span className="text-[10px] text-[#9aa399]">{t("loading")}</span>}
                        </div>

                        {createPlanOpen && (
                            <V2Dialog
                                title={tp("createDraftTitle")}
                                closeLabel={t("close")}
                                onClose={() => setCreatePlanOpen(false)}
                            >
                                <form
                                    onSubmit={(e) => {
                                        e.preventDefault();
                                        setCreatePlanOpen(false);
                                        setPlanForm({ title: "", description: "" });
                                    }}
                                    className="space-y-3"
                                >
                                    <V2Field label={tp("planTitleLabel")}>
                                        <input
                                            type="text"
                                            value={planForm.title}
                                            onChange={(e) => setPlanForm({ ...planForm, title: e.target.value })}
                                            className={v2InputClass}
                                            required
                                        />
                                    </V2Field>
                                    <V2Field label={tp("planDescLabel")}>
                                        <textarea
                                            value={planForm.description}
                                            onChange={(e) => setPlanForm({ ...planForm, description: e.target.value })}
                                            className={`${v2InputClass} h-24`}
                                        />
                                    </V2Field>
                                    <V2FormActions
                                        saveLabel={t("save")}
                                        cancelLabel={t("cancel")}
                                        busy={false}
                                        onCancel={() => {
                                            setCreatePlanOpen(false);
                                            setPlanForm({ title: "", description: "" });
                                        }}
                                    />
                                </form>
                            </V2Dialog>
                        )}

                        <V2Table headers={[
                            tp("colTitle"),
                            tp("colStatus"),
                            tp("colProgress"),
                            tp("colCreatedBy"),
                            tp("colCreatedAt"),
                        ]}>
                            {workPlans.length === 0 ? (
                                <tr>
                                    <td colSpan={5} className="py-4 text-center text-[11px] text-[#9aa399]">
                                        {tp("noWorkPlans")}
                                    </td>
                                </tr>
                            ) : (
                                workPlans.map((p) => (
                                    <tr key={p.id} className="border-b border-[#f0ead9]">
                                        <td className="py-3 px-3 text-[11px] font-bold">{p.title}</td>
                                        <td className="py-3 px-3 text-[11px]">{p.status}</td>
                                        <td className="py-3 px-3 text-[11px]">
                                            {p.progress != null ? (
                                                <>
                                                    {p.progress}%
                                                    {p.slaStatus === "voting_overdue" && (
                                                        <span className="ml-1 inline-block rounded bg-[#fdecea] px-1.5 py-0.5 text-[9px] font-bold text-[#b91c1c]">
                                                            {tp("slaVotingOverdue")}
                                                        </span>
                                                    )}
                                                </>
                                            ) : (
                                                <span className="text-[#9aa399]">-</span>
                                            )}
                                        </td>
                                        <td className="py-3 px-3 text-[11px]">{p.createdBy?.name || p.createdBy?.email || "-"}</td>
                                        <td className="py-3 px-3 text-[11px]">{new Date(p.createdAt).toLocaleDateString(dateLocale)}</td>
                                    </tr>
                                ))
                            )}
                        </V2Table>
                    </V2Panel>
                )}

                {/* التبويب 2: مهام المكتب */}
                {activeTab === "tasks" && (
                    <V2Panel title={tp("tasksTitle")} note={tp("tasksNote")}>
                        <div className="flex items-center justify-between gap-2 mb-3">
                            {tasksLoading && <span className="text-[10px] text-[#9aa399]">{t("loading")}</span>}
                        </div>

                        <V2Table headers={[
                            tp("colTitle"),
                            tp("colStatus"),
                            tp("colPriority"),
                            tp("colDueDate"),
                            tp("colAssignee"),
                        ]}>
                            {tasks.length === 0 ? (
                                <tr>
                                    <td colSpan={5} className="py-4 text-center text-[11px] text-[#9aa399]">
                                        {tp("noTasks")}
                                    </td>
                                </tr>
                            ) : (
                                tasks.map((task) => (
                                    <tr key={task.id} className="border-b border-[#f0ead9]">
                                        <td className="py-3 px-3 text-[11px] font-bold">{task.title}</td>
                                        <td className="py-3 px-3 text-[11px]">{task.status}</td>
                                        <td className="py-3 px-3 text-[11px]">{task.priority}</td>
                                        <td className="py-3 px-3 text-[11px]">
                                            {task.dueDate ? new Date(task.dueDate).toLocaleDateString(dateLocale) : "-"}
                                        </td>
                                        <td className="py-3 px-3 text-[11px]">{task.assigneeName || "-"}</td>
                                    </tr>
                                ))
                            )}
                        </V2Table>
                    </V2Panel>
                )}

                {/* التبويب 3: متطوعو المكتب + طلبات الانضمام */}
                {activeTab === "volunteers" && (
                    <>
                        <V2Panel title={tp("volunteersTitle")} note={tp("volunteersNote")}>
                            <div className="flex items-center justify-between gap-2 mb-3">
                                {volunteersLoading && <span className="text-[10px] text-[#9aa399]">{t("loading")}</span>}
                            </div>

                            <V2Table headers={[
                                tp("colName"),
                                tp("colEmail"),
                                tp("colPhone"),
                                tp("colStatus"),
                                tp("colSkills"),
                                tp("colContract"),
                            ]}>
                                {volunteers.length === 0 ? (
                                    <tr>
                                        <td colSpan={6} className="py-4 text-center text-[11px] text-[#9aa399]">
                                            {tp("noVolunteers")}
                                        </td>
                                    </tr>
                                ) : (
                                    volunteers.map((v) => (
                                        <tr key={v.id} className="border-b border-[#f0ead9]">
                                            <td className="py-3 px-3 text-[11px] font-bold">{v.name}</td>
                                            <td className="py-3 px-3 text-[11px]">{v.email}</td>
                                            <td className="py-3 px-3 text-[11px]">{v.phone || "-"}</td>
                                            <td className="py-3 px-3 text-[11px]">{v.status}</td>
                                            <td className="py-3 px-3 text-[11px]">{v.skills || "-"}</td>
                                            <td className="py-3 px-3 text-[11px]">
                                                {v.status === "approved" && v.contractUrl ? (
                                                    <V2IconButton
                                                        label={tp("downloadContract")}
                                                        onClick={() => {
                                                            if (v.contractUrl) window.open(v.contractUrl, "_blank");
                                                        }}
                                                        children={<Download size={12} />}
                                                    />
                                                ) : (
                                                    <span className="text-[#9aa399]">-</span>
                                                )}
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </V2Table>
                        </V2Panel>

                        <V2Panel title={tp("requestsTitle")} note={tp("requestsNote")}>
                            <div className="flex items-center justify-between gap-2 mb-3">
                                <V2PrimaryButton
                                    label={tp("requestAddVolunteer")}
                                    onClick={() => setCreateRequestOpen(true)}
                                    children={<UserPlus size={14} />}
                                />
                                {requestsLoading && <span className="text-[10px] text-[#9aa399]">{t("loading")}</span>}
                            </div>

                            {createRequestOpen && (
                                <V2Dialog
                                    title={tp("requestAddTitle")}
                                    closeLabel={t("close")}
                                    onClose={() => {
                                        setCreateRequestOpen(false);
                                        setRequestForm({ fullName: "", email: "", phone: "", proposedRole: "", notes: "" });
                                    }}
                                >
                                    <form
                                        onSubmit={async (e) => {
                                            e.preventDefault();
                                            try {
                                                await v2Api("/api/volunteer-requests", {
                                                    method: "POST",
                                                    headers: { "Content-Type": "application/json" },
                                                    body: JSON.stringify({
                                                        unitId: office.id,
                                                        fullName: requestForm.fullName,
                                                        email: requestForm.email,
                                                        phone: requestForm.phone,
                                                        proposedRole: requestForm.proposedRole,
                                                        notes: requestForm.notes,
                                                    }),
                                                });
                                                setCreateRequestOpen(false);
                                                setRequestForm({ fullName: "", email: "", phone: "", proposedRole: "", notes: "" });
                                                loadVolunteerRequests();
                                            } catch (err: any) {
                                                console.error(err);
                                            }
                                        }}
                                        className="space-y-3"
                                    >
                                        <V2Field label={tp("fieldFullName")}>
                                            <input
                                                type="text"
                                                value={requestForm.fullName}
                                                onChange={(e) => setRequestForm({ ...requestForm, fullName: e.target.value })}
                                                className={v2InputClass}
                                                required
                                            />
                                        </V2Field>
                                        <V2Field label={tp("fieldEmail")}>
                                            <input
                                                type="email"
                                                value={requestForm.email}
                                                onChange={(e) => setRequestForm({ ...requestForm, email: e.target.value })}
                                                className={v2InputClass}
                                                required
                                            />
                                        </V2Field>
                                        <V2Field label={tp("fieldPhone")}>
                                            <input
                                                type="tel"
                                                value={requestForm.phone}
                                                onChange={(e) => setRequestForm({ ...requestForm, phone: e.target.value })}
                                                className={v2InputClass}
                                            />
                                        </V2Field>
                                        <V2Field label={tp("fieldProposedRole")}>
                                            <input
                                                type="text"
                                                value={requestForm.proposedRole}
                                                onChange={(e) => setRequestForm({ ...requestForm, proposedRole: e.target.value })}
                                                className={v2InputClass}
                                                required
                                            />
                                        </V2Field>
                                        <V2Field label={tp("fieldNotes")}>
                                            <textarea
                                                value={requestForm.notes}
                                                onChange={(e) => setRequestForm({ ...requestForm, notes: e.target.value })}
                                                className={`${v2InputClass} h-24`}
                                            />
                                        </V2Field>
                                        <V2FormActions
                                            saveLabel={t("sendRequest")}
                                            cancelLabel={t("cancel")}
                                            busy={false}
                                            onCancel={() => {
                                                setCreateRequestOpen(false);
                                                setRequestForm({ fullName: "", email: "", phone: "", proposedRole: "", notes: "" });
                                            }}
                                        />
                                    </form>
                                </V2Dialog>
                            )}

                            <V2Table headers={[
                                tp("colFullName"),
                                tp("colEmail"),
                                tp("colProposedRole"),
                                tp("colStatus"),
                                tp("colRequestedBy"),
                                tp("colCreatedAt"),
                            ]}>
                                {volunteerRequests.length === 0 ? (
                                    <tr>
                                        <td colSpan={6} className="py-4 text-center text-[11px] text-[#9aa399]">
                                            {tp("noRequests")}
                                        </td>
                                    </tr>
                                ) : (
                                    volunteerRequests.map((r) => (
                                        <tr key={r.id} className="border-b border-[#f0ead9]">
                                            <td className="py-3 px-3 text-[11px] font-bold">{r.fullName}</td>
                                            <td className="py-3 px-3 text-[11px]">{r.email}</td>
                                            <td className="py-3 px-3 text-[11px]">{r.proposedRole}</td>
                                            <td className="py-3 px-3 text-[11px]">{statusPill(r.status, t)}</td>
                                            <td className="py-3 px-3 text-[11px]">{r.requestedBy?.name || r.requestedBy?.email || "-"}</td>
                                            <td className="py-3 px-3 text-[11px]">{new Date(r.createdAt).toLocaleDateString(dateLocale)}</td>
                                        </tr>
                                    ))
                                )}
                            </V2Table>
                        </V2Panel>
                    </>
                )}

                {/* قسم تقرير الأداء والتصدير */}
                <V2Panel title={tp("reportTitle")} note={tp("reportNote")}>
                    <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                            <div className="rounded-lg border border-[#e6ddc9] bg-[#fdfcf9] p-3">
                                <div className="text-[10px] text-[#6f7a70]">{tp("reportPlans")}</div>
                                <div className="text-[13px] font-bold text-[#123b24]">{report?.plans?.total ?? 0}</div>
                            </div>
                            <div className="rounded-lg border border-[#e6ddc9] bg-[#fdfcf9] p-3">
                                <div className="text-[10px] text-[#6f7a70]">{tp("reportTasks")}</div>
                                <div className="text-[13px] font-bold text-[#123b24]">{report?.tasks?.total ?? 0}</div>
                            </div>
                            <div className="rounded-lg border border-[#e6ddc9] bg-[#fdfcf9] p-3">
                                <div className="text-[10px] text-[#6f7a70]">{tp("reportCompleted")}</div>
                                <div className="text-[13px] font-bold text-[#123b24]">{report?.tasks?.completed ?? 0}</div>
                            </div>
                            <div className="rounded-lg border border-[#e6ddc9] bg-[#fdfcf9] p-3">
                                <div className="text-[10px] text-[#6f7a70]">{tp("reportCompletion")}</div>
                                <div className="text-[13px] font-bold text-[#123b24]">{report?.tasks?.completionPercent ?? 0}%</div>
                            </div>
                        </div>
                        <div className="flex items-center gap-2">
                            {reportLoading && <span className="text-[10px] text-[#9aa399]">{t("loading")}</span>}
                            <V2PrimaryButton
                                label={tp("exportReport")}
                                onClick={() => {
                                    const pdfUrl = `/api/reports/office-performance/pdf?unitId=${encodeURIComponent(office.id)}`;
                                    window.location.href = pdfUrl;
                                }}
                                children={<Download size={14} />}
                            />
                        </div>
                    </div>
                </V2Panel>

                {/* التبويب 4: المنشورات الاجتماعية */}
                {activeTab === "socialPosts" && (
                    <V2Panel title={tp("socialPostsTitle")} note={tp("socialPostsNote")}>
                        <div className="flex items-center justify-between gap-2 mb-3">
                            <V2PrimaryButton
                                label={tp("createPost")}
                                onClick={() => setCreatePostOpen(true)}
                                children={<Plus size={14} />}
                            />
                            {socialPostsLoading && <span className="text-[10px] text-[#9aa399]">{t("loading")}</span>}
                        </div>

                        {createPostOpen && (
                            <V2Dialog
                                title={tp("createPostTitle")}
                                closeLabel={t("close")}
                                onClose={() => {
                                    setCreatePostOpen(false);
                                    setPostForm({ title: "", content: "", imageUrl: "", videoUrl: "", platforms: ["facebook", "instagram", "twitter"] });
                                }}
                            >
                                <form
                                    onSubmit={async (e) => {
                                        e.preventDefault();
                                        try {
                                            await v2Api("/api/social-posts", {
                                                method: "POST",
                                                headers: { "Content-Type": "application/json" },
                                                body: JSON.stringify({
                                                    title: postForm.title,
                                                    content: postForm.content,
                                                    imageUrl: postForm.imageUrl || null,
                                                    videoUrl: postForm.videoUrl || null,
                                                    platforms: postForm.platforms,
                                                    locale,
                                                }),
                                            });
                                            setCreatePostOpen(false);
                                            setPostForm({ title: "", content: "", imageUrl: "", videoUrl: "", platforms: ["facebook", "instagram", "twitter"] });
                                            loadSocialPosts();
                                        } catch (err: any) {
                                            console.error(err);
                                        }
                                    }}
                                    className="space-y-3"
                                >
                                    <V2Field label={tp("postTitleLabel")}>
                                        <input
                                            type="text"
                                            value={postForm.title}
                                            onChange={(e) => setPostForm({ ...postForm, title: e.target.value })}
                                            className={v2InputClass}
                                            required
                                        />
                                    </V2Field>
                                    <V2Field label={tp("postContentLabel")}>
                                        <textarea
                                            value={postForm.content}
                                            onChange={(e) => setPostForm({ ...postForm, content: e.target.value })}
                                            className={`${v2InputClass} h-32`}
                                            required
                                        />
                                    </V2Field>
                                    <V2Field label={tp("postImageUrlLabel")}>
                                        <input
                                            type="url"
                                            value={postForm.imageUrl}
                                            onChange={(e) => setPostForm({ ...postForm, imageUrl: e.target.value })}
                                            className={v2InputClass}
                                        />
                                    </V2Field>
                                    <V2Field label={tp("postVideoUrlLabel")}>
                                        <input
                                            type="url"
                                            value={postForm.videoUrl}
                                            onChange={(e) => setPostForm({ ...postForm, videoUrl: e.target.value })}
                                            className={v2InputClass}
                                        />
                                    </V2Field>
                                    <V2Field label={tp("postPlatformsLabel")}>
                                        <div className="flex flex-wrap gap-2">
                                            {["facebook", "instagram", "twitter", "youtube", "tiktok"].map((p) => (
                                                <label key={p} className="flex items-center gap-2 cursor-pointer select-none">
                                                    <input
                                                        type="checkbox"
                                                        checked={postForm.platforms.includes(p)}
                                                        onChange={(e) => {
                                                            const checked = e.target.checked;
                                                            setPostForm({
                                                                ...postForm,
                                                                platforms: checked
                                                                    ? [...postForm.platforms, p]
                                                                    : postForm.platforms.filter((x) => x !== p),
                                                            });
                                                        }}
                                                        className="rounded border-[#c9c9c9] text-[#123b24] focus:ring-[#123b24]"
                                                    />
                                                    {p}
                                                </label>
                                            ))}
                                        </div>
                                    </V2Field>
                                    <V2FormActions
                                        saveLabel={t("save")}
                                        cancelLabel={t("cancel")}
                                        busy={false}
                                        onCancel={() => {
                                            setCreatePostOpen(false);
                                            setPostForm({ title: "", content: "", imageUrl: "", videoUrl: "", platforms: ["facebook", "instagram", "twitter"] });
                                        }}
                                    />
                                </form>
                            </V2Dialog>
                        )}

                        <V2Table headers={[
                            tp("colTitle"),
                            tp("colContent"),
                            tp("colPlatforms"),
                            tp("colStatus"),
                            tp("colAuthor"),
                            tp("colCreatedAt"),
                        ]}>
                            {socialPosts.length === 0 ? (
                                <tr>
                                    <td colSpan={6} className="py-4 text-center text-[11px] text-[#9aa399]">
                                        {tp("noSocialPosts")}
                                    </td>
                                </tr>
                            ) : (
                                socialPosts.map((post) => (
                                    <tr key={post.id} className="border-b border-[#f0ead9]">
                                        <td className="py-3 px-3 text-[11px] font-bold">{post.title}</td>
                                        <td className="py-3 px-3 text-[11px] text-[#6f7a70] truncate max-w-[200px]">{post.content}</td>
                                        <td className="py-3 px-3 text-[11px]">{post.platforms.join(", ")}</td>
                                        <td className="py-3 px-3 text-[11px]">{statusPill(post.status, t)}</td>
                                        <td className="py-3 px-3 text-[11px]">{post.authorName || "-"}</td>
                                        <td className="py-3 px-3 text-[11px]">{new Date(post.createdAt).toLocaleDateString(dateLocale)}</td>
                                        <td className="py-3 px-3 text-[11px]">
                                            {post.status === "draft" && (
                                                <>
                                                    <V2IconButton
                                                        label={tp("approve")}
                                                        onClick={() => {
                                                            setReviewOpen(post);
                                                            setReviewAction("approve");
                                                        }}
                                                        children={<CheckCircle2 size={12} />}
                                                    />
                                                    <V2IconButton
                                                        label={tp("requestChanges")}
                                                        onClick={() => {
                                                            setReviewOpen(post);
                                                            setReviewAction("request_changes");
                                                        }}
                                                        children={<ShieldAlert size={12} />}
                                                    />
                                                </>
                                            )}
                                            {post.status === "approved" && (
                                                <V2IconButton
                                                    label={tp("publish")}
                                                    onClick={() => {
                                                        setReviewOpen(post);
                                                        setReviewAction("publish");
                                                    }}
                                                    children={<RefreshCw size={12} />}
                                                />
                                            )}
                                            {post.status === "published" && post.publishedUrl && (
                                                <V2IconButton
                                                    label={tp("openPlatform")}
                                                    onClick={() => window.open(post.publishedUrl!, "_blank")}
                                                    children={<ExternalLink size={12} />}
                                                />
                                            )}
                                        </td>
                                    </tr>
                                ))
                            )}
                        </V2Table>

                        {reviewOpen && (
                            <V2Dialog
                                title={tp("reviewTitle")}
                                closeLabel={t("close")}
                                onClose={() => {
                                    setReviewOpen(null);
                                    setReviewNote("");
                                }}
                            >
                                <form
                                    onSubmit={async (e) => {
                                        e.preventDefault();
                                        try {
                                            await v2Api(`/api/social-posts/${reviewOpen.id}/review`, {
                                                method: "PATCH",
                                                headers: { "Content-Type": "application/json" },
                                                body: JSON.stringify({ action: reviewAction, note: reviewNote }),
                                            });
                                            setReviewOpen(null);
                                            setReviewNote("");
                                            loadSocialPosts();
                                        } catch (err: any) {
                                            console.error(err);
                                        }
                                    }}
                                    className="space-y-3"
                                >
                                    <V2Field label={tp("postContentLabel")}>
                                        <textarea
                                            value={reviewOpen.content}
                                            readOnly
                                            className={`${v2InputClass} h-24 bg-[#fdfcf9]`}
                                        />
                                    </V2Field>
                                    <V2Field label={tp("reviewActionLabel")}>
                                        <select
                                            value={reviewAction}
                                            onChange={(e) => setReviewAction(e.target.value as any)}
                                            className={v2InputClass}
                                        >
                                            <option value="approve">{tp("actionApprove")}</option>
                                            <option value="request_changes">{tp("actionRequestChanges")}</option>
                                            <option value="publish">{tp("actionPublish")}</option>
                                            <option value="fail">{tp("actionFail")}</option>
                                        </select>
                                    </V2Field>
                                    <V2Field label={tp("reviewNoteLabel")}>
                                        <textarea
                                            value={reviewNote}
                                            onChange={(e) => setReviewNote(e.target.value)}
                                            className={`${v2InputClass} h-24`}
                                        />
                                    </V2Field>
                                    <V2FormActions
                                        saveLabel={t("save")}
                                        cancelLabel={t("cancel")}
                                        busy={false}
                                        onCancel={() => {
                                            setReviewOpen(null);
                                            setReviewNote("");
                                        }}
                                    />
                                </form>
                            </V2Dialog>
                        )}
                    </V2Panel>
                )}
            </div>
        </V2Shell>
    );
}
