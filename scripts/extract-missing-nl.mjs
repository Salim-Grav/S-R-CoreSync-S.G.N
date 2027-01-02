import fs from "fs";

function extractKeys(obj, prefix = "") {
    const result = {};
    for (const [k, v] of Object.entries(obj)) {
        const fullKey = prefix ? prefix + "." + k : k;
        if (v && typeof v === "object" && !Array.isArray(v)) {
            Object.assign(result, extractKeys(v, fullKey));
        } else {
            result[fullKey] = v;
        }
    }
    return result;
}

const en = JSON.parse(fs.readFileSync("mobile/i18n/en.json", "utf8"));
const nl = JSON.parse(fs.readFileSync("mobile/i18n/nl.json", "utf8"));

const enFlat = extractKeys(en);
const nlFlat = extractKeys(nl);

const missing = {};
for (const [k, v] of Object.entries(enFlat)) {
    if (!(k in nlFlat)) {
        missing[k] = v;
    }
}

console.log("Missing keys count:", Object.keys(missing).length);
fs.writeFileSync("scripts/missing-nl-keys.json", JSON.stringify(missing, null, 2));
console.log("Saved to scripts/missing-nl-keys.json");
