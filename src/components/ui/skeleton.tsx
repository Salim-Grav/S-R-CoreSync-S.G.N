"use client";

import { cn } from "@/lib/utils";

export function Skeleton({
  className,
  variant = "default",
  ...props
}: {
  className?: string;
  variant?: "default" | "circular" | "text" | "avatar";
  [key: string]: unknown;
}) {
  const variants = {
    default: "h-4 w-24 rounded-md",
    circular: "h-8 w-8 rounded-full",
    text: "h-3 w-full rounded-md",
    avatar: "h-10 w-10 rounded-full",
  };

  return (
    <div
      className={cn(
        "animate-pulse rounded-md bg-muted",
        variants[variant],
        className
      )}
      {...props}
    />
  );
}

export function SkeletonText({
  lines = 3,
  className,
  ...props
}: {
  lines?: number;
  className?: string;
  [key: string]: unknown;
}) {
  return (
    <div className={cn("flex flex-col gap-2 w-full", className)} {...props}>
      {Array.from({ length: lines }).map((_, i) => (
        <Skeleton
          key={i}
          variant="text"
          className={cn(i === lines - 1 ? "w-2/3" : "w-full")}
        />
      ))}
    </div>
  );
}

export function SkeletonCard({ className, ...props }: { className?: string; [key: string]: unknown }) {
  return (
    <div
      className={cn(
        "bg-card border border-border rounded-xl p-6 animate-pulse",
        className
      )}
      {...props}
    >
      <div className="flex flex-col gap-4">
        <Skeleton variant="default" className="h-4 w-1/3" />
        <SkeletonText lines={2} />
        <div className="flex gap-2">
          <Skeleton variant="default" className="h-3 w-1/4" />
          <Skeleton variant="default" className="h-3 w-1/3" />
        </div>
      </div>
    </div>
  );
}

export function SkeletonList({ count = 5, className, ...props }: { count?: number; className?: string; [key: string]: unknown }) {
  return (
    <div className={cn("flex flex-col gap-4", className)} {...props}>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="flex gap-4">
          <Skeleton variant="circular" className="shrink-0" />
          <div className="flex flex-col gap-2">
            <Skeleton variant="text" className="w-3/4" />
            <Skeleton variant="text" className="w-1/2" />
          </div>
        </div>
      ))}
    </div>
  );
}
