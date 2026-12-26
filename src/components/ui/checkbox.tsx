"use client";

import * as React from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

export interface CheckboxProps
  extends React.InputHTMLAttributes<HTMLInputElement> {}

const Checkbox = React.forwardRef<HTMLInputElement, CheckboxProps>(
  ({ className, checked, ...props }, ref) => {
    return (
      <span className={cn("inline-flex items-center justify-center peer", className)}>
        <input
          type="checkbox"
          data-slot="checkbox"
          checked={checked}
          ref={ref}
          className={cn(
            "peer h-4 w-4 shrink-0 rounded-sm border border-input bg-background checked:bg-primary checked:text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
            className
          )}
          {...props}
        />
        {checked && (
          <Check className="h-3.5 w-3.5 text-primary-foreground" />
        )}
      </span>
    );
  }
);
Checkbox.displayName = "Checkbox";

export { Checkbox };
