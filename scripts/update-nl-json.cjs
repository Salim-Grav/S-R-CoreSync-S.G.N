const fs = require('fs');
const path = 'messages/nl.json';
let data = JSON.parse(fs.readFileSync(path, 'utf8'));
if (!data.dashboardV2.pages) data.dashboardV2.pages = {};
data.dashboardV2.pages.reports = {
    "title": "Weekelijkse Rapporten",
    "subtitle": "Bekijk en maak weekelijkse rapporten voor de prestaties van organisatiekantoren",
    "generate": "Nieuw Rapport Maken",
    "list": "Rapportenlijst",
    "filter": "Filter op Kantoor",
    "allUnits": "Alle Kantoren",
    "noReports": "Nog geen weekelijkse rapporten",
    "noSummary": "Geen samenvatting",
    "systemReport": "Systeemrapport",
    "system": "Systeem",
    "loading": "Bezig met laden...",
    "metrics": "Prestatiemetrieken",
    "metricsTotalReports": "Totaal Rapporten",
    "metricsGenerated": "Gegenereerd",
    "metricsReviewed": "Beoordeeld",
    "metricsSent": "Verzonden",
    "columns": {
        "title": "Titel",
        "office": "Kantoor",
        "status": "Status",
        "date": "Datum",
        "generatedBy": "Gemaakt Door"
    },
    "status": {
        "generated": "Gegenereerd",
        "reviewed": "Beoordeeld",
        "sent": "Verzonden"
    }
};
fs.writeFileSync(path, JSON.stringify(data, null, 2), 'utf8');
console.log('Successfully updated nl.json');
