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

const ar = JSON.parse(fs.readFileSync("mobile/i18n/ar.json", "utf8"));
const en = JSON.parse(fs.readFileSync("mobile/i18n/en.json", "utf8"));
const nl = JSON.parse(fs.readFileSync("mobile/i18n/nl.json", "utf8"));

const arKeys = new Set(extractKeys(ar));
const enKeys = new Set(extractKeys(en));
const nlKeys = new Set(extractKeys(nl));

console.log("ar keys:", arKeys.size);
console.log("en keys:", enKeys.size);
console.log("nl keys:", nlKeys.size);
console.log("");

console.log("=== In en but NOT in nl ===");
const enNotNl = [...enKeys].filter(k => !nlKeys.has(k));
console.log(enNotNl.length);
enNotNl.forEach(k => console.log("  - " + k));
console.log("");

console.log("=== In ar but NOT in nl ===");
const arNotNl = [...arKeys].filter(k => !nlKeys.has(k));
console.log(arNotNl.length);
arNotNl.forEach(k => console.log("  - " + k));
console.log("");

console.log("=== In nl but NOT in en ===");
const nlNotEn = [...nlKeys].filter(k => !enKeys.has(k));
console.log(nlNotEn.length);
nlNotEn.forEach(k => console.log("  - " + k));
console.log("");

console.log("=== In nl but NOT in ar ===");
const nlNotAr = [...nlKeys].filter(k => !arKeys.has(k));
console.log(nlNotAr.length);
nlNotAr.forEach(k => console.log("  - " + k));
