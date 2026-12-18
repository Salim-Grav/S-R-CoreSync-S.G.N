export const TECH_SUPERVISOR_EMAIL = "m.salim.aziz@gmail.com";

export function getDelegatedOwnerEmail(): string | null {
    const envEmail = process.env.DELEGATED_OWNER_EMAIL;
    if (!envEmail || typeof envEmail !== "string") {
        return null;
    }
    const trimmed = envEmail.trim().toLowerCase();
    return trimmed.length > 0 ? trimmed : null;
}

export function isTechSupervisor(email?: string | null): boolean {
    if (!email) return false;
    return email.trim().toLowerCase() === TECH_SUPERVISOR_EMAIL;
}

export function isDelegatedOwner(email?: string | null): boolean {
    if (!email) return false;
    const delegated = getDelegatedOwnerEmail();
    if (!delegated) return false;
    return email.trim().toLowerCase() === delegated;
}

export function isSpecialFullAdmin(email?: string | null): boolean {
    return isTechSupervisor(email) || isDelegatedOwner(email);
}

export function shouldHideUserAccount(email?: string | null): boolean {
    if (!email) return false;
    const lower = email.trim().toLowerCase();
    // Never expose or list DELEGATED_OWNER in public/dashboard responses
    if (isDelegatedOwner(lower)) {
        return true;
    }
    return false;
}

export function filterHiddenUsers<T extends { email?: string | null }>(items: T[]): T[] {
    return items.filter((item) => !shouldHideUserAccount(item.email));
}
