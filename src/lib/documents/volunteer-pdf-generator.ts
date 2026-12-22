/**
 * volunteer-pdf-generator.ts
 * مولّد PDF رسمي لعقد التطوع الهولندي (Vrijwilligersovereenkomst)
 * يستخدم pdfkit لإنشاء المستند و qrcode لإنشاء رمز التحقق السريع.
 * GDPR-compliant: لا يخزّن أي بيانات شخصية في الكود أو في Git.
 * جميع البيانات تُمرّر ديناميكياً من النموذج أو قاعدة البيانات.
 */

import PDFDocument from "pdfkit";
import QRCode from "qrcode";
import { SITE_URL } from "@/lib/site";
import {
    SGN_ORGANIZATION_INFO,
    BOARD_OFFICERS,
    OFFICIAL_VOLUNTEER_ARTICLES,
} from "./templates";

/**
 * بيانات المتطوع المطلوبة لإنشاء العقد
 */
export interface VolunteerContractData {
    volunteerId: string;
    volunteerName: string;
    volunteerEmail: string;
    volunteerPhone?: string;
    volunteerAddress?: string;
    volunteerCity?: string;
    volunteerBirthDate?: string;
    volunteerIdNumber?: string;
    department?: string;
    startDate: string; // تاريخ البدء (ISO string)
    noticePeriod?: string; // فترة الإشعار (افتراضياً één maand / 4 weken)
    hoursPerWeek?: string;
    signatoryName?: string; // اسم موقع من مجلس الإدارة (افتراضياً رئيس المجلس)
    signatoryTitleNl?: string;
    signatoryTitleAr?: string;
    issueDate?: string; // تاريخ الإصدار (افتراضياً اليوم)
    city?: string; // مدينة الإصدار
    language?: "nl" | "ar" | "bilingual";
}

/**
 * نتيجة إنشاء PDF
 */
export interface PdfGenerationResult {
    buffer: Buffer;
    fileName: string;
    mimeType: string;
}

/**
 * استخراج صورة توقيع رئيس المجلس من الملفات العامة
 * إذا لم توجد الصورة، يتم رسم توقيع نصي أنيق بدلاً منها.
 */
async function loadChairmanSignature(): Promise<Buffer | null> {
    const candidatePaths = [
        "public/images/board/chairman.png",
        "public/images/board/abdulmunem_al-shaman.png",
    ];

    for (const p of candidatePaths) {
        try {
            const res = await fetch(`file:///${p.replace(/^\//, "")}`);
            if (res.ok) {
                const arr = await res.arrayBuffer();
                return Buffer.from(arr);
            }
        } catch {
            // تجاهل ومحاولة المسار التالي
        }
    }
    return null;
}

/**
 * رسم خط فاصل أنيق في أسفل الصفحة (توقيع/ختم)
 */
function drawSealLine(doc: PDFKit.PDFDocument, y: number, width: number) {
    doc
        .lineWidth(0.5)
        .moveTo(50, y)
        .lineTo(width - 50, y)
        .stroke("#1a5632");
}

/**
 * رسم QR code في المستند
 */
async function drawQrCode(
    doc: PDFKit.PDFDocument,
    url: string,
    x: number,
    y: number,
    size: number
): Promise<void> {
    const qrDataUrl = await QRCode.toDataURL(url, {
        width: size * 4,
        margin: 2,
        color: { dark: "#1a5632", light: "#ffffff" },
    });
    doc.image(qrDataUrl, x, y, { width: size, height: size });
}

/**
 * تنسيق التاريخ بالعربية (أرقام شرقية عربية) أو الهولندية
 */
function formatDate(iso: string, lang: "nl" | "ar"): string {
    const d = new Date(iso);
    if (lang === "ar") {
        const arDigits = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"];
        const day = arDigits[d.getDate()];
        const month = arDigits[d.getMonth() + 1];
        const year = arDigits[d.getFullYear() % 100];
        return `${day}/${month}/${year}`;
    }
    return d.toLocaleDateString("nl-NL", {
        day: "numeric",
        month: "long",
        year: "numeric",
    });
}

/**
 * إنشاء PDF عقد التطوع الهولندي
 */
export async function generateVolunteerContractPdf(
    data: VolunteerContractData
): Promise<PdfGenerationResult> {
    const {
        volunteerId,
        volunteerName,
        volunteerEmail,
        volunteerPhone,
        volunteerAddress,
        volunteerCity,
        volunteerBirthDate,
        volunteerIdNumber,
        department,
        startDate,
        noticePeriod = "één maand (4 weken)",
        hoursPerWeek = "10-12",
        signatoryName = BOARD_OFFICERS[0].name,
        signatoryTitleNl = BOARD_OFFICERS[0].titleNl,
        signatoryTitleAr = BOARD_OFFICERS[0].titleAr,
        issueDate = new Date().toISOString(),
        city = SGN_ORGANIZATION_INFO.postcodeCity,
        language = "nl",
    } = data;

    const doc = new PDFDocument({
        size: "A4",
        margin: 50,
        info: {
            Title: "Vrijwilligersovereenkomst - " + volunteerName,
            Author: SGN_ORGANIZATION_INFO.nameNl,
            Subject: "Vrijwilligersovereenkomst conform Nederlandse Wetgeving",
            Creator: "S&R CoreSync (SGN)",
        },
    });

    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));

    const pageWidth = doc.page.width;
    const pageHeight = doc.page.height;
    const org = SGN_ORGANIZATION_INFO;

    // ================= الرأس =================
    doc.fontSize(16).font("Helvetica-Bold").fillColor("#1a5632");
    doc.text(org.nameNl, 50, 40, { align: "center" });

    doc.fontSize(10).font("Helvetica").fillColor("#333333");
    doc.text(org.address, 50, 58, { align: "center" });
    doc.text(
        `KvK: ${org.kvkNumber}  |  ${org.website}  |  ${org.contactEmail}`,
        50,
        70,
        { align: "center" }
    );

    drawSealLine(doc, 85, pageWidth);

    // ================= العنوان =================
    doc.moveDown(1);
    doc.fontSize(18).font("Helvetica-Bold").fillColor("#1a1a2e");
    doc.text("Vrijwilligersovereenkomst", 50, 100, { align: "center" });

    doc.fontSize(12).font("Helvetica").fillColor("#64748b");
    doc.text(
        "conform de fiscale vrijwilligersregeling van de Belastingdienst en art. 7:610 BW",
        50,
        120,
        { align: "center" }
    );

    drawSealLine(doc, 135, pageWidth);

    // ================= بيانات الأطراف =================
    let y = 150;

    doc.fontSize(11).font("Helvetica-Bold").fillColor("#1a5632");
    doc.text("Partijen", 50, y);

    y += 20;
    doc.fontSize(9.5).font("Helvetica").fillColor("#333333");

    // الطرف الأول: المنظمة
    doc.text("1. De organisatie (opdrachtgever):", 50, y);
    y += 14;
    doc.text(org.nameNl, 70, y);
    y += 12;
    doc.text(org.address, 70, y);
    y += 12;
    doc.text(`KvK-nummer: ${org.kvkNumber}`, 70, y);
    y += 12;
    doc.text(`E-mail: ${org.contactEmail}`, 70, y);
    y += 12;
    doc.text(`Website: ${org.website}`, 70, y);
    y += 20;

    // الطرف الثاني: المتطوع
    doc.text("2. De vrijwilliger:", 50, y);
    y += 14;
    doc.text(`Naam: ${volunteerName}`, 70, y);
    y += 12;
    if (volunteerEmail) doc.text(`E-mail: ${volunteerEmail}`, 70, y);
    y += 12;
    if (volunteerPhone) doc.text(`Telefoon: ${volunteerPhone}`, 70, y);
    y += 12;
    if (volunteerAddress) doc.text(`Adres: ${volunteerAddress}`, 70, y);
    y += 12;
    if (volunteerCity) doc.text(`Plaats: ${volunteerCity}`, 70, y);
    y += 12;
    if (volunteerBirthDate) doc.text(`Geboortedatum: ${formatDate(volunteerBirthDate, "nl")}`, 70, y);
    y += 12;
    if (volunteerIdNumber) doc.text(`ID-nummer: ${volunteerIdNumber}`, 70, y);
    y += 25;

    // ================= مواد العقد =================
    doc.fontSize(11).font("Helvetica-Bold").fillColor("#1a5632");
    doc.text("Artikelen van de overeenkomst", 50, y);
    y += 20;

    doc.fontSize(9.5).font("Helvetica").fillColor("#333333");

    for (const article of OFFICIAL_VOLUNTEER_ARTICLES) {
        doc.fontSize(10).font("Helvetica-Bold").fillColor("#1a1a2e");
        doc.text(article.titleNl, 50, y);
        y += 14;

        doc.fontSize(9.5).font("Helvetica").fillColor("#333333");
        for (const para of article.paragraphsNl) {
            // استبدال القيم الديناميكية
            let text = para;
            if (article.number === 2) {
                text = text.replace(":(10-12) uur per week", `gemiddeld ${hoursPerWeek} uur per week`);
                text = text.replace("één maand, oftewel 4 weken", noticePeriod);
            }
            doc.text(text, 70, y, { width: pageWidth - 120 });
            y += 40; // مسافة بين الفقرات
        }
        y += 10;
    }

    // ================= التواريخ =================
    y += 10;
    doc.fontSize(10).font("Helvetica-Bold").fillColor("#1a5632");
    doc.text("Datum en duur", 50, y);
    y += 16;

    doc.fontSize(9.5).font("Helvetica").fillColor("#333333");
    doc.text(`Startdatum: ${formatDate(startDate, "nl")}`, 70, y);
    y += 14;
    doc.text(`Datum van ondertekening: ${formatDate(issueDate, "nl")}`, 70, y);
    y += 14;
    doc.text(`Plaats van ondertekening: ${city}`, 70, y);
    y += 30;

    // ================= التوقيعات =================
    doc.fontSize(11).font("Helvetica-Bold").fillColor("#1a5632");
    doc.text("Handtekeningen", 50, y);
    y += 20;

    // خط توقيع المتطوع
    doc.lineWidth(0.5).moveTo(70, y).lineTo(250, y).stroke("#999999");
    doc.fontSize(8.5).font("Helvetica").fillColor("#64748b");
    doc.text(volunteerName, 70, y + 6, { width: 180, align: "center" });
    doc.text("De vrijwilliger", 70, y + 16, { width: 180, align: "center" });

    // خط توقيع رئيس المجلس
    doc.lineWidth(0.5).moveTo(pageWidth - 250, y).lineTo(pageWidth - 70, y).stroke("#999999");
    doc.text(signatoryName, pageWidth - 250, y + 6, { width: 180, align: "center" });
    doc.text(signatoryTitleNl, pageWidth - 250, y + 16, { width: 180, align: "center" });

    y += 40;

    // ================= QR Code للتحقق =================
    const verifyUrl = `${SITE_URL}/verify/${volunteerId}`;
    const qrSize = 70;
    const qrX = pageWidth - 50 - qrSize;
    const qrY = y;

    await drawQrCode(doc, verifyUrl, qrX, qrY, qrSize);

    doc.fontSize(8).font("Helvetica").fillColor("#64748b");
    doc.text("Scan voor verificatie", qrX, qrY + qrSize + 4, {
        width: qrSize,
        align: "center",
    });
    doc.text(verifyUrl, qrX, qrY + qrSize + 14, {
        width: qrSize,
        align: "center",
    });

    // ================= التذييل =================
    const footerY = pageHeight - 60;
    drawSealLine(doc, footerY, pageWidth);
    doc.fontSize(7.5).font("Helvetica").fillColor("#999999");
    doc.text(
        `Uitgegeven door ${org.nameNl} — KvK ${org.kvkNumber} — ${org.website}`,
        50,
        footerY + 10,
        { align: "center", width: pageWidth - 100 }
    );
    doc.text(
        "Dit document is gegenereerd digitaal en is geldig met een QR-code voor verificatie.",
        50,
        footerY + 20,
        { align: "center", width: pageWidth - 100 }
    );

    // إنهاء المستند
    doc.end();

    return new Promise<PdfGenerationResult>((resolve, reject) => {
        doc.on("end", () => {
            const buffer = Buffer.concat(chunks);
            resolve({
                buffer,
                fileName: `Vrijwilligersovereenkomst_${volunteerId}.pdf`,
                mimeType: "application/pdf",
            });
        });
        doc.on("error", reject);
    });
}

export { SGN_ORGANIZATION_INFO, BOARD_OFFICERS };
