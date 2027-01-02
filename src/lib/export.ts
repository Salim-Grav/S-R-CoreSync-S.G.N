import * as XLSX from "xlsx";

/**
 * خيارات تصدير البيانات المشتركة بين CSV و XLSX.
 */
export type ExportOptions = {
    /** اسم الملف بدون امتداد */
    fileName: string;
    /** رؤوس الأعمدة (باللغة الحالية) */
    headers: string[];
    /** صفوف البيانات (كل صف مصفوفة من الخلايا) */
    rows: (string | number | null | undefined)[][];
    /** اسم الورقة في ملف XLSX (اختياري) */
    sheetName?: string;
};

/**
 * تنظيف خلية CSV لمنع حقن الصيغ (CSV injection) واقتباس القيم التي تحتوي على فاصلة أو سطر جديد.
 */
function csvCell(value: string | number | null | undefined): string {
    const raw = value == null ? "" : String(value);
    // منع حقن الصيغ: إذا بدأت الخلية بـ = + - @ أو Tab أو سطر جديد، أضف علامة تنصيص أمامها
    const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    // إذا contian فاصلة أو اقتباس أو سطر جديد، غلف الخلية باقتباسات واقتبس الاقتباسات الداخلية
    if (/[",\r\n]/.test(safe)) {
        return `"${safe.replace(/"/g, '""')}"`;
    }
    return safe;
}

/**
 * توليد محتوى CSV مع BOM (UTF-8) بحيث يفتح النص العربي بشكل صحيح في Microsoft Excel.
 */
export function generateCsv({ headers, rows }: ExportOptions): string {
    const headerLine = headers.map((h) => csvCell(h)).join(",");
    const bodyLines = rows.map((row) => row.map((cell) => csvCell(cell)).join(","));
    return "\uFEFF" + [headerLine, ...bodyLines].join("\r\n");
}

/**
 * توليد ملف XLSX كBuffer.
 */
export function generateXlsx({
    headers,
    rows,
    sheetName = "Sheet1",
}: ExportOptions): Buffer {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
    XLSX.utils.book_append_sheet(wb, ws, sheetName);
    return XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
}

/**
 * بناء استجابة NextResponse لتصدير CSV مع رؤوس HTTP مناسبة.
 */
export function buildCsvResponse(csvContent: string, fileName: string) {
    return new Response(csvContent, {
        headers: {
            "Content-Type": "text/csv; charset=utf-8",
            "Content-Disposition": `attachment; filename="${fileName}.csv"`,
            "Cache-Control": "no-store",
        },
    });
}

/**
 * بناء استجابة NextResponse لتصدير XLSX مع رؤوس HTTP مناسبة.
 */
export function buildXlsxResponse(buffer: Buffer, fileName: string) {
    return new Response(buffer as unknown as BodyInit, {
        headers: {
            "Content-Type":
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "Content-Disposition": `attachment; filename="${fileName}.xlsx"`,
            "Cache-Control": "no-store",
        },
    });
}
