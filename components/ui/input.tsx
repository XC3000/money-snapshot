import * as React from "react";
import { Input as InputPrimitive } from "@base-ui/react/input";
import { cn } from "cn";

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(
        "h-11 w-full min-w-0 rounded-[var(--radius-btn)] border border-line bg-surface-3 px-3.5 py-2 text-[15px] leading-[22px] text-ink transition-colors outline-none file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-ink placeholder:text-ink-2 focus-visible:border-gold focus-visible:ring-2 focus-visible:ring-gold/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-out aria-invalid:ring-2 aria-invalid:ring-out/30",
        className,
      )}
      {...props}
    />
  );
}

export { Input };
