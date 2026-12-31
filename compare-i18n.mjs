import fs from "fs";

function extractKeys(obj, prefix = "") {
    const keys = [];
    for (const [k, v] of Object.entries(obj)) {
        const fullKey = prefix ? prefix + "." + k : k;
        if (v && typeof v === "object" && !Array.isArray(v)) {
            keys.push(...extractKeys(v, fullKey));
        } else {
            keys.push(fullKey);
        }
    }
    return keys;
}

const locales = ["ar", "en", "nl"];
const results = {};

for (const locale of locales) {
    const mobile = JSON.parse(fs.readFileSync("mobile/i18n/" + locale + ".json", "utf8"));
    const web = JSON.parse(fs.readFileSync("messages/" + locale + ".json", "utf8"));
    const mobileKeys = extractKeys(mobile);
    const webKeys = extractKeys(web);
    const mobileSet = new Set(mobileKeys);
    const webSet = new Set(webKeys);
    const inMobileNotWeb = [...mobileSet].filter((k) => !webSet.has(k));
    const inWebNotMobile = [...webSet].filter((k) => !mobileSet.has(k));
    results[locale] = {
        mobileCount: mobileKeys.length,
        webCount: webKeys.length,
        inMobileNotWeb,
        inWebNotMobile,
    };
    console.log("=== " + locale.toUpperCase() + " ===");
    console.log("Mobile keys: " + mobileKeys.length);
    console.log("Web keys: " + webKeys.length);
    console.log("In mobile but NOT in web (" + inMobileNotWeb.length + "):");
    inMobileNotWeb.forEach((k) => console.log("  - " + k));
    console.log("In web but NOT in mobile (" + inWebNotMobile.length + "):");
    inWebNotMobile.forEach((k) => console.log("  - " + k));
    console.log("");
}

fs.writeFileSync("i18n-comparison-report.json", JSON.stringify(results, null, 2));
console.log("Report saved to i18n-comparison-report.json");
