"use client";

import type { ReactNode } from "react";
import { X } from "lucide-react";

export const v2InputClass =
  "w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm text-foreground outline-none transition-colors focus:border-ring";

export async function v2Api<T = any>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { cache: "no-store", ...init });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as any)?.error || `HTTP ${res.status}`);
  return data as T;
}

export function V2Dialog({
  title,
  closeLabel,
  onClose,
  children,
}: {
  title: string;
  closeLabel: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-background/50 p-4"
      onMouseDown={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-border bg-card p-6 shadow-2xl"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="mb-5 flex items-center justify-between gap-4 border-b border-border pb-4">
          <h2 className="text-lg font-black text-foreground">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            title={closeLabel}
            aria-label={closeLabel}
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-accent"
          >
            <X size={17} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function V2Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <label className="mb-4 block">
      <span className="mb-1.5 block text-xs font-black text-muted-foreground">{label}</span>
      {children}
      {hint && <span className="mt-1.5 block text-[10px] text-muted-foreground">{hint}</span>}
    </label>
  );
}

export function V2FormError({ text }: { text: string }) {
  return (
    <p className="mb-4 rounded-xl border border-destructive/20 bg-destructive/5 px-3 py-2.5 text-xs font-bold text-destructive">
      {text}
    </p>
  );
}

export function V2FormActions({
  saveLabel,
  cancelLabel,
  busy,
  onCancel,
}: {
  saveLabel: string;
  cancelLabel: string;
  busy: boolean;
  onCancel: () => void;
}) {
  return (
    <div className="mt-6 flex items-center justify-end gap-2 border-t border-border pt-4">
      <button
        type="button"
        onClick={onCancel}
        className="rounded-xl border border-border px-4 py-2 text-xs font-black text-muted-foreground hover:bg-accent"
      >
        {cancelLabel}
      </button>
      <button
        type="submit"
        disabled={busy}
        className="rounded-xl bg-primary px-5 py-2 text-xs font-black text-primary-foreground shadow-sm hover:bg-primary/90 disabled:opacity-50"
      >
        {saveLabel}
      </button>
    </div>
  );
}

export function V2IconButton({
  label,
  onClick,
  children,
  danger = false,
  disabled = false,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
  danger?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      disabled={disabled}
      className={`rounded-lg border p-1.5 transition-colors disabled:opacity-50 ${danger
        ? "border-destructive/20 text-destructive hover:bg-destructive/5"
        : "border-border text-muted-foreground hover:bg-accent"
        }`}
    >
      {children}
    </button>
  );
}

export function V2PrimaryButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children?: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-black text-primary-foreground shadow-sm hover:bg-primary/90"
    >
      {children}
      {label}
    </button>
  );
}
