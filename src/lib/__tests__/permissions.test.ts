import { describe, it, expect } from "vitest";
import {
  PERMISSION_FLAG_KEYS,
  PERMISSION_TO_FLAG,
  resolveFlags,
  hasFlag,
  hasCapability,
} from "../permissions";
import { getModuleFromPermission } from "../server-permissions";

describe("6 Permission Flags & RBAC", () => {
  it("contains all 6 office permission flags", () => {
    expect(PERMISSION_FLAG_KEYS).toEqual([
      "canManageDepartmentMembers",
      "canCreateWorkPlans",
      "canAssignTasks",
      "canWriteContent",
      "canApprovePublish",
      "canViewReports",
    ]);
  });

  it("grants all flags to level 0 (Developer) and level 1 (Leadership)", () => {
    for (const lvl of [0, 1]) {
      const flags = resolveFlags({ roleLevel: lvl, status: "active" });
      for (const k of PERMISSION_FLAG_KEYS) {
        expect(flags[k]).toBe(true);
      }
      expect(hasCapability({ roleLevel: lvl, status: "active" }, "settings.edit")).toBe(true);
      expect(hasCapability({ roleLevel: lvl, status: "active" }, "news.publish")).toBe(true);
    }
  });

  it("denies all capabilities when status is pending or suspended", () => {
    for (const status of ["pending", "suspended"]) {
      expect(hasCapability({ roleLevel: 0, isSystemOwner: true, status }, "news.publish")).toBe(false);
      expect(hasFlag({ roleLevel: 1, status }, "canManageDepartmentMembers")).toBe(false);
    }
  });

  it("respects granular flags for level 2 / level 3 users", () => {
    const writer = {
      roleLevel: 3,
      status: "active",
      flags: { canWriteContent: true, canApprovePublish: false },
    };
    expect(hasCapability(writer, "news.create")).toBe(true);
    expect(hasCapability(writer, "pages.create")).toBe(true);
    expect(hasCapability(writer, "news.publish")).toBe(false);
    expect(hasCapability(writer, "settings.edit")).toBe(false);
  });

  it("maps every permission to a valid flag or ownerOnly", () => {
    const valid = new Set<string>([...PERMISSION_FLAG_KEYS, "ownerOnly"]);
    for (const target of Object.values(PERMISSION_TO_FLAG)) {
      expect(valid.has(target)).toBe(true);
    }
  });

  it("extracts module from permission string", () => {
    expect(getModuleFromPermission("news.create")).toBe("news");
    expect(getModuleFromPermission("work_plans.create")).toBe("work_plans");
    expect(getModuleFromPermission("audit.view")).toBe("audit");
  });
});
