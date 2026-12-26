"use client";

import type { LucideIcon } from "lucide-react";
import { Inbox, AlertCircle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function EmptyState({
  title,
  description,
  icon: Icon = Inbox,
  action,
  variant = "default",
  className,
}: {
  title: string;
  description?: string;
  icon?: LucideIcon;
  action?: {
    label: string;
    onClick: () => void;
    icon?: LucideIcon;
  };
  variant?: "default" | "error" | "success" | "warning";
  className?: string;
}) {
  const variantConfigs = {
    default: {
      bg: "bg-gray-100 dark:bg-gray-800",
      text: "text-gray-600 dark:text-gray-300",
      border: "border-gray-200 dark:border-gray-700",
      iconBg: "bg-gray-200 dark:bg-gray-700",
      iconText: "text-gray-400",
    },
    error: {
      bg: "bg-red-50 dark:bg-red-900/10",
      text: "text-red-600 dark:text-red-400",
      border: "border-red-200 dark:border-red-800",
      iconBg: "bg-red-100 dark:bg-red-900/30",
      iconText: "text-red-500 dark:text-red-400",
      icon: AlertCircle,
    },
    success: {
      bg: "bg-emerald-50 dark:bg-emerald-900/10",
      text: "text-emerald-600 dark:text-emerald-400",
      border: "border-emerald-200 dark:border-emerald-800",
      iconBg: "bg-emerald-100 dark:bg-emerald-900/30",
      iconText: "text-emerald-500 dark:text-emerald-400",
    },
    warning: {
      bg: "bg-amber-50 dark:bg-amber-900/10",
      text: "text-amber-600 dark:text-amber-400",
      border: "border-amber-200 dark:border-amber-800",
      iconBg: "bg-amber-100 dark:bg-amber-900/30",
      iconText: "text-amber-500 dark:text-amber-400",
    },
  };

  const config = variantConfigs[variant];
  const DisplayIcon = variant === "error" ? AlertCircle : Icon;

  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed p-8 text-center sm:p-12",
        config.bg,
        config.border,
        className
      )}
    >
      <div
        className={cn(
          "flex h-12 w-12 items-center justify-center rounded-xl",
          config.iconBg,
          config.iconText
        )}
      >
        <DisplayIcon className="h-6 w-6" />
      </div>
      <h3 className={cn("text-lg font-semibold", config.text)}>{title}</h3>
      {description && (
        <p className={cn("text-sm text-muted-foreground dark:text-muted-foreground/80", config.text)}>{description}</p>
      )}
      {action && (
        <Button
          onClick={action.onClick}
          className="mt-4 w-full sm:w-auto"
        >
          {action.icon && <action.icon className="mr-2 h-4 w-4" />}
          {action.label}
        </Button>
      )}
    </div>
  );
}

export function EmptyStateWithRetry({
  title,
  description,
  onRetry,
}: {
  title: string;
  description?: string;
  onRetry: () => void;
}) {
  return (
    <EmptyState
      variant="error"
      icon={AlertCircle}
      title={title}
      description={description}
      action={{
        label: "إعادة المحاولة",
        onClick: onRetry,
        icon: RefreshCw,
      }}
    />
  );
}
