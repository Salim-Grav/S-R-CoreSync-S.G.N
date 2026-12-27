const fs = require('fs');
const path = 'messages/ar.json';
let data = JSON.parse(fs.readFileSync(path, 'utf8'));
if (!data.dashboardV2.pages) data.dashboardV2.pages = {};
data.dashboardV2.pages.reports = {
    "title": "التقارير الأسبوعية",
    "subtitle": "عرض وإنشاء التقارير الأسبوعية لأداء المكاتب التنظيمية",
    "generate": "إنشاء تقرير جديد",
    "list": "قائمة التقارير",
    "filter": "تصفية حسب المكتب",
    "allUnits": "جميع المكاتب",
    "noReports": "لا توجد تقارير أسبوعية بعد",
    "noSummary": "بدون ملخص",
    "systemReport": "تقرير نظام عام",
    "system": "النظام",
    "loading": "جاري التحميل...",
    "metrics": "مقاييس الأداء",
    "metricsTotalReports": "إجمالي التقارير",
    "metricsGenerated": "تم الإنشاء",
    "metricsReviewed": "تم المراجعة",
    "metricsSent": "تم الإرسال",
    "columns": {
        "title": "العنوان",
        "office": "المكتب",
        "status": "الحالة",
        "date": "التاريخ",
        "generatedBy": "أنشأه"
    },
    "status": {
        "generated": "تم الإنشاء",
        "reviewed": "تم المراجعة",
        "sent": "تم الإرسال"
    }
};
fs.writeFileSync(path, JSON.stringify(data, null, 2), 'utf8');
console.log('Successfully updated ar.json');
