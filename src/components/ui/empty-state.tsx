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
      bg: "bg-muted",
      text: "text-muted-foreground",
      border: "border-border",
      iconBg: "bg-muted",
      iconText: "text-muted-foreground",
    },
    error: {
      bg: "bg-destructive/10",
      text: "text-destructive",
      border: "border-destructive/40",
      iconBg: "bg-destructive/10",
      iconText: "text-destructive",
      icon: AlertCircle,
    },
    success: {
      bg: "bg-success/10",
      text: "text-success",
      border: "border-success/40",
      iconBg: "bg-success/10",
      iconText: "text-success",
    },
    warning: {
      bg: "bg-warning/10",
      text: "text-warning",
      border: "border-warning/40",
      iconBg: "bg-warning/10",
      iconText: "text-warning",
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
        <p className="text-sm text-muted-foreground">{description}</p>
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
        label: "إعادة المحاولة", // i18n-ignore
        onClick: onRetry,
        icon: RefreshCw,
      }}
    />
  );
}
