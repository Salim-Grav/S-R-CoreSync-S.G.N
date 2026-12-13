"use client";

import { useEffect } from "react";
import { useLocale } from "next-intl";
import { toStandardNumbers } from "@/lib/date";

const EASTERN_DIGIT_RE = /[\u0660-\u0669\u06F0-\u06F9]/;

/**
 * Walks text nodes under `root` and converts any leaked Eastern Arabic digits (٠-٩)
 * to standard Western digits (0-9). Invoked strictly outside the `ar` locale so
 * Arabic pages preserve Eastern Arabic numerals per AGENTS.md.
 */
export function normalizeDomEasternDigits(root: Node): number {
  if (typeof document === "undefined" || !root) return 0;
  let updated = 0;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
  let node: Node | null;
  while ((node = walker.nextNode())) {
    const parentTag = node.parentElement?.tagName;
    if (parentTag === "SCRIPT" || parentTag === "STYLE" || parentTag === "TEXTAREA") {
      continue;
    }
    const val = node.nodeValue;
    if (val && EASTERN_DIGIT_RE.test(val)) {
      const next = toStandardNumbers(val);
      if (next !== val) {
        node.nodeValue = next;
        updated += 1;
      }
    }
  }
  return updated;
}

export function LocaleSync() {
  const locale = useLocale();

  useEffect(() => {
    const dir = locale === "ar" ? "rtl" : "ltr";
    document.documentElement.dir = dir;
    document.documentElement.lang = locale;

    if (locale === "ar" || !document.body) {
      return;
    }

    normalizeDomEasternDigits(document.body);

    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.type === "characterData" && m.target.nodeValue && EASTERN_DIGIT_RE.test(m.target.nodeValue)) {
          const parentTag = m.target.parentElement?.tagName;
          if (parentTag !== "SCRIPT" && parentTag !== "STYLE" && parentTag !== "TEXTAREA") {
            m.target.nodeValue = toStandardNumbers(m.target.nodeValue);
          }
        } else if (m.type === "childList") {
          for (const added of m.addedNodes) {
            normalizeDomEasternDigits(added);
          }
        }
      }
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });

    return () => observer.disconnect();
  }, [locale]);

  return null;
}
