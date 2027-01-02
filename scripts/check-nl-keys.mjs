import fs from "fs";

const nl = JSON.parse(fs.readFileSync("mobile/i18n/nl.json", "utf8"));

function hasKey(obj, path) {
    const parts = path.split(".");
    let cur = obj;
    for (const p of parts) {
        if (!cur || typeof cur !== "object" || !(p in cur)) return false;
        cur = cur[p];
    }
    return true;
}

const testKeys = [
    "dashboardV2.officialDashboard",
    "dashboardV2.communityName",
    "dashboardV2.nav.overview",
    "pages.members.title",
    "pages.tasks.title",
    "save",
    "cancel",
    "breadcrumbBoard",
    "permissions.news.create",
    "modules.news",
    "org.levels.0",
    "confirmDeleteFinal",
    "techSupervisor",
    "tasksTitle",
    "kpi.members",
    "breadcrumbTasks",
];

testKeys.forEach((k) => console.log(k + ": " + hasKey(nl, k)));

console.log("\ndashboardV2 top keys:", Object.keys(nl.dashboardV2 || {}));
console.log("Has nav:", "nav" in (nl.dashboardV2 || {}));
console.log("Has pages:", "pages" in (nl.dashboardV2 || {}));
console.log("Has permissions:", "permissions" in (nl.dashboardV2 || {}));
console.log("Has modules:", "modules" in (nl.dashboardV2 || {}));
console.log("Has org:", "org" in (nl.dashboardV2 || {}));
console.log("Has tasksTitle:", "tasksTitle" in nl);
console.log("Has save:", "save" in nl);
console.log("Has breadcrumbBoard:", "breadcrumbBoard" in nl);
