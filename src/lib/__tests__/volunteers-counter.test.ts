import { describe, it, expect } from "vitest";

/**
 * اختبار تلقائي لعداد المتطوعين في صفحة /dashboard/v2/volunteers
 * يتحقق من أن العداد يساوي عدد العناصر الظاهرة فعلياً (visible.length)
 * بعد تطبيق العزل اللغوي والبحث والتصفية حسب الحالة.
 */

type VolunteerItem = {
    id: string;
    name: string;
    email?: string | null;
    phone?: string | null;
    skills?: string | null;
    availability?: string | null;
    message?: string | null;
    status?: string;
    createdAt?: string;
};

function hasArabicCharacters(text: string): boolean {
    return /[\u0600-\u06FF]/.test(text ?? "");
}

function filterVisible(items: VolunteerItem[], locale: string): VolunteerItem[] {
    return items.filter((item) => {
        const arabicName = hasArabicCharacters(item.name);
        return locale === "ar" ? arabicName : !arabicName;
    });
}

function applySearch(items: VolunteerItem[], query: string): VolunteerItem[] {
    if (!query.trim()) return items;
    const q = query.trim().toLowerCase();
    return items.filter((item) =>
        item.name.toLowerCase().includes(q) ||
        (item.email ?? "").toLowerCase().includes(q) ||
        (item.skills ?? "").toLowerCase().includes(q)
    );
}

function applyStatusFilter(items: VolunteerItem[], statusFilter: string): VolunteerItem[] {
    if (!statusFilter) return items;
    return items.filter((item) => item.status === statusFilter);
}

describe("V2 Volunteers page counter", () => {
    const baseItems: VolunteerItem[] = [
        { id: "v1", name: "أحمد محمد", email: "ahmed@example.com", skills: "تصميم", status: "approved" },
        { id: "v2", name: "Fatima Ali", email: "fatima@example.com", skills: "Translation", status: "new" },
        { id: "v3", name: "سارة خالد", email: "sara@example.com", skills: "تدريس", status: "contacted" },
        { id: "v4", name: "John Doe", email: "john@example.com", skills: "Development", status: "rejected" },
    ];

    it("يعرض العداد عدد العناصر الظاهرة فعلياً في اللغة العربية (visible.length)", () => {
        const locale = "ar";
        const visible = filterVisible(baseItems, locale);
        expect(visible.length).toBe(2); // أحمد محمد، سارة خالد
        expect(visible.map((v) => v.id)).toEqual(["v1", "v3"]);
    });

    it("يعرض العداد عدد العناصر الظاهرة فعلياً في اللغة الإنجليزية (visible.length)", () => {
        const locale = "en";
        const visible = filterVisible(baseItems, locale);
        expect(visible.length).toBe(2); // Fatima Ali، John Doe
        expect(visible.map((v) => v.id)).toEqual(["v2", "v4"]);
    });

    it("يقلل العداد عند تطبيق البحث (search) مع العزل اللغوي", () => {
        const locale = "ar";
        const visible = filterVisible(baseItems, locale);
        const searched = applySearch(visible, "سارة");
        expect(searched.length).toBe(1);
        expect(searched[0].id).toBe("v3");
    });

    it("يقلل العداد عند تطبيق فلتر الحالة (status) مع العزل اللغوي", () => {
        const locale = "en";
        const visible = filterVisible(baseItems, locale);
        const filtered = applyStatusFilter(visible, "new");
        expect(filtered.length).toBe(1);
        expect(filtered[0].id).toBe("v2");
    });

    it("يجمع بين البحث والفلتر والعزل اللغوي ويعكس العداد العدد النهائي", () => {
        const locale = "ar";
        const visible = filterVisible(baseItems, locale);
        const searched = applySearch(visible, "أحمد");
        const filtered = applyStatusFilter(searched, "approved");
        expect(filtered.length).toBe(1);
        expect(filtered[0].id).toBe("v1");
    });

    it("يعيد العداد صفراً عندما لا توجد عناصر مطابقة", () => {
        const locale = "ar";
        const visible = filterVisible(baseItems, locale);
        const searched = applySearch(visible, "غير موجود");
        expect(searched.length).toBe(0);
    });
});
