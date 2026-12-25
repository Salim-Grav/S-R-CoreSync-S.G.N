import type { ReactNode } from "react";

export function V2Intro({ title, note, children }: { title: string; note: string; children?: ReactNode }) {
  return (
    <div className="mb-7 flex w-full max-w-full flex-wrap items-end justify-between gap-3 overflow-x-hidden">
      <div>
        <h1 className="text-2xl font-black tracking-tight sm:text-[30px] text-foreground">{title}</h1>
        <p className="mt-2 text-xs text-muted-foreground">{note}</p>
      </div>
      {children}
    </div>
  );
}

export function V2Panel({
  title,
  note,
  children,
  className = "",
}: {
  title?: string;
  note?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`w-full max-w-full overflow-x-hidden rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-sm ${className}`}>
      {title && <h2 className="text-sm font-black text-foreground">{title}</h2>}
      {note && <p className="mt-1 text-[11px] text-muted-foreground">{note}</p>}
      {children}
    </section>
  );
}

export function V2Message({ text, error = false }: { text: string; error?: boolean }) {
  return (
    <div
      className={`rounded-2xl border px-6 py-12 text-center text-sm ${error ? "border-destructive/20 bg-destructive/5 font-bold text-destructive" : "border-border bg-card text-foreground"
        }`}
    >
      {text}
    </div>
  );
}

export function V2Pill({ tone, children }: { tone: "good" | "warn" | "bad" | "neutral"; children: ReactNode }) {
  const styles = {
    good: "bg-emerald-100 text-emerald-900 dark:bg-emerald-900/20 dark:text-emerald-200",
    warn: "bg-amber-100 text-amber-900 dark:bg-amber-900/20 dark:text-amber-200",
    bad: "bg-red-100 text-red-900 dark:bg-red-900/20 dark:text-red-200",
    neutral: "bg-muted text-muted-foreground dark:bg-muted dark:text-muted-foreground",
  }[tone];
  return <span className={`rounded-full px-2.5 py-1 text-[10px] font-black ${styles}`}>{children}</span>;
}

export function V2Table({
  headers,
  children,
  minWidth = "700px",
  className = "",
}: {
  headers: ReactNode[];
  children: ReactNode;
  minWidth?: string;
  className?: string;
}) {
  return (
    <div className={`w-full max-w-full overflow-x-auto ${className}`}>
      <table className={`w-full border-collapse text-sm text-foreground`} style={{ minWidth }}>
        <thead>
          <tr className="border-b border-border text-[11px] font-black text-muted-foreground">
            {headers.map((header, idx) => (
              <th key={idx} className="py-2.5 px-3 text-start">
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {children}
        </tbody>
      </table>
    </div>
  );
}
