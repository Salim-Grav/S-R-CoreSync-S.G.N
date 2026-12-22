import { describe, it, expect } from "vitest";
import {
  PERMISSION_FLAG_KEYS,
  PERMISSION_TO_FLAG,
  resolveFlags,
  hasFlag,
  hasCapability,
  resolveUnionFlags,
  hasCapabilityUnion,
} from "../permissions";
import { getModuleFromPermission } from "../server-permissions";

describe("7 Permission Flags & RBAC", () => {
  it("contains all 7 office permission flags", () => {
    expect(PERMISSION_FLAG_KEYS).toEqual([
      "canManageDepartmentMembers",
      "canCreateWorkPlans",
      "canAssignTasks",
      "canWriteContent",
      "canApprovePublish",
      "canViewReports",
      "canManageMembershipCards",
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

  it("gates membership card management behind its own dedicated flag", () => {
    const financeClerk = {
      roleLevel: 3,
      status: "active",
      flags: { canManageMembershipCards: true },
    };
    expect(hasCapability(financeClerk, "membership_cards.view")).toBe(true);
    expect(hasCapability(financeClerk, "membership_cards.manage")).toBe(true);
    // لا تمنح صلاحية البطاقات أي وصول لإعدادات النظام أو صلاحيات أخرى
    expect(hasCapability(financeClerk, "settings.manage")).toBe(false);
    expect(hasCapability(financeClerk, "news.publish")).toBe(false);

    const noCardFlag = {
      roleLevel: 2,
      status: "active",
      flags: { canManageDepartmentMembers: true, canViewReports: true },
    };
    expect(hasCapability(noCardFlag, "membership_cards.view")).toBe(false);
    expect(hasCapability(noCardFlag, "membership_cards.manage")).toBe(false);

    // القيادة (المستوى 1) تملك كل الصلاحيات
    expect(
      hasCapability({ roleLevel: 1, status: "active" }, "membership_cards.manage")
    ).toBe(true);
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

describe("RBAC Union (Multi-Role / Multi-Office)", () => {
  const baseFlags = {
    canManageDepartmentMembers: false,
    canCreateWorkPlans: false,
    canAssignTasks: false,
    canWriteContent: false,
    canApprovePublish: false,
    canViewReports: false,
    canManageMembershipCards: false,
  };

  it("resolveUnionFlags merges base flags with all active assignment flags (UNION)", () => {
    const result = resolveUnionFlags(baseFlags, [
      { canCreateWorkPlans: true, canAssignTasks: false },
      { canAssignTasks: true, canViewReports: true },
      null,
      undefined,
    ]);

    expect(result.canCreateWorkPlans).toBe(true);
    expect(result.canAssignTasks).toBe(true);
    expect(result.canViewReports).toBe(true);
    expect(result.canWriteContent).toBe(false);
    expect(result.canManageDepartmentMembers).toBe(false);
  });

  it("resolveUnionFlags returns empty flags when no base and no assignments", () => {
    const result = resolveUnionFlags(null, []);
    for (const key of PERMISSION_FLAG_KEYS) {
      expect(result[key]).toBe(false);
    }
  });

  it("resolveUnionFlags keeps base flags when assignments list is empty", () => {
    const result = resolveUnionFlags({ canWriteContent: true }, []);
    expect(result.canWriteContent).toBe(true);
    expect(result.canCreateWorkPlans).toBe(false);
  });

  it("hasCapabilityUnion returns true when any active assignment grants the permission", () => {
    const subject = { roleLevel: 3, status: "active", flags: baseFlags };
    expect(
      hasCapabilityUnion(subject, "work_plans.create", [
        { canCreateWorkPlans: true },
        { canAssignTasks: true },
      ])
    ).toBe(true);
  });

  it("hasCapabilityUnion returns false when no assignment grants the permission", () => {
    const subject = { roleLevel: 3, status: "active", flags: baseFlags };
    expect(
      hasCapabilityUnion(subject, "news.publish", [
        { canCreateWorkPlans: true },
        { canAssignTasks: true },
      ])
    ).toBe(false);
  });

  it("hasCapabilityUnion returns true when base flag grants the permission (no assignments needed)", () => {
    const subject = { roleLevel: 3, status: "active", flags: { canWriteContent: true } };
    expect(hasCapabilityUnion(subject, "news.create", [])).toBe(true);
  });

  it("hasCapabilityUnion returns false when subject status is not active", () => {
    const subject = { roleLevel: 3, status: "suspended", flags: baseFlags };
    expect(
      hasCapabilityUnion(subject, "work_plans.create", [{ canCreateWorkPlans: true }])
    ).toBe(false);
  });

  it("hasCapabilityUnion returns true for system owner regardless of assignments", () => {
    const subject = { roleLevel: 3, status: "active", isSystemOwner: true, flags: baseFlags };
    expect(hasCapabilityUnion(subject, "settings.edit", [])).toBe(true);
  });

  it("hasCapabilityUnion returns true for level 1 (leadership) regardless of assignments", () => {
    const subject = { roleLevel: 1, status: "active", flags: baseFlags };
    expect(hasCapabilityUnion(subject, "settings.edit", [])).toBe(true);
  });
});
