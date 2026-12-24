"use client";

import { useEffect, useState } from "react";

/**
 * شريط تقدّم علوي باللون الذهبي والأخضر الزمردي يتفاعل مع التمرير.
 */
export function ScrollProgressBar() {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const onScroll = () => {
      const h = document.documentElement;
      const total = h.scrollHeight - h.clientHeight;
      const value = total > 0 ? (h.scrollTop / total) * 100 : 0;
      setProgress(Math.min(100, Math.max(0, value)));
    };

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <div
      aria-hidden="true"
      className="fixed top-0 inset-x-0 h-[3px] z-[60] pointer-events-none bg-transparent"
    >
      <div
        className="h-full bg-gradient-to-r from-[#c8a84e] via-[#f0cf6b] to-[#1a5632] transition-[width] duration-75"
        style={{ width: `${progress}%` }}
      />
    </div>
  );
}
