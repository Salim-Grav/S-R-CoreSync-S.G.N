"use client";

import { useEffect, useState } from "react";
import {
  DEFAULT_FEATURE_FLAGS,
  type FeatureFlagSnapshot,
} from "@/lib/feature-flags";

const INITIAL_MAP: FeatureFlagSnapshot = Object.fromEntries(
  DEFAULT_FEATURE_FLAGS.map((f) => [
    f.key,
    {
      isEnabled: f.isEnabled,
      isVisible: f.isVisible,
      nameAr: f.nameAr,
      routePath: f.routePath,
    },
  ])
);

export function useFeatureFlags() {
  const [flags, setFlags] = useState<FeatureFlagSnapshot>(INITIAL_MAP);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/feature-flags", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data?.flags) return;
        setFlags((prev) => ({ ...prev, ...data.flags }));
      })
      .catch(() => {
        // Keep safe defaults
      })
      .finally(() => {
        if (active) setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const isVisible = (key: string) => {
    const item = flags[key];
    if (!item) return true;
    return Boolean(item.isEnabled && item.isVisible);
  };

  const isEnabled = (key: string) => {
    const item = flags[key];
    if (!item) return true;
    return Boolean(item.isEnabled);
  };

  return { flags, loaded, isVisible, isEnabled };
}
