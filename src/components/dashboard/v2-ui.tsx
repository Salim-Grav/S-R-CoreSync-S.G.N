import type { ReactNode } from "react";

export function V2Intro({ title, note, children }: { title: string; note: string; children?: ReactNode }) {
  return (
    <div className="mb-7 flex w-full max-w-full flex-wrap items-end justify-between gap-3 overflow-x-hidden">
      <div>
        <h1 className="text-2xl font-black tracking-tight sm:text-[30px]">{title}</h1>
        <p className="mt-2 text-xs text-[#8a958b]">{note}</p>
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
    <section className={`w-full max-w-full overflow-x-hidden rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 shadow-sm ${className}`}>
      {title && <h2 className="text-sm font-black">{title}</h2>}
      {note && <p className="mt-1 text-[11px] text-[#8a958b]">{note}</p>}
      {children}
    </section>
  );
}

export function V2Message({ text, error = false }: { text: string; error?: boolean }) {
  return (
    <div
      className={`rounded-2xl border px-6 py-12 text-center text-sm ${error ? "border-red-200 bg-red-50 font-bold text-red-700" : "border-[#e6ddc9] bg-white text-[#8a958b]"
        }`}
    >
      {text}
    </div>
  );
}

export function V2Pill({ tone, children }: { tone: "good" | "warn" | "bad" | "neutral"; children: ReactNode }) {
  const styles = {
    good: "bg-[#e7f0e8] text-[#1a5632]",
    warn: "bg-[#f5ecd6] text-[#8a6a1f]",
    bad: "bg-[#fbe9e7] text-[#b42318]",
    neutral: "bg-[#f2f3ef] text-[#6f7a70]",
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
      <table className={`w-full border-collapse text-sm`} style={{ minWidth }}>
        <thead>
          <tr className="border-b border-[#e6ddc9] text-[11px] font-black text-[#9aa399]">
            {headers.map((header, idx) => (
              <th key={idx} className="py-2.5 px-3 text-start">
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[#f2f0ea]">
          {children}
        </tbody>
      </table>
    </div>
  );
}
