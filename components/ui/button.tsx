"use client";

import { useState } from "react";
import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { cn } from "cn";

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center gap-2 rounded-[var(--radius-btn)] border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-[transform,background-color,box-shadow,opacity] duration-150 outline-none select-none focus-visible:border-gold focus-visible:ring-2 focus-visible:ring-gold/60 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-out [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground hover:opacity-90",
        gold:
          "bg-gold text-primary-foreground hover:opacity-90 shadow-sm",
        outline:
          "border-line bg-surface-1 text-ink hover:bg-surface-2 aria-expanded:bg-surface-2",
        secondary:
          "bg-surface-2 text-ink border-line hover:bg-surface-3",
        ghost:
          "text-ink-2 hover:bg-surface-2 hover:text-ink aria-expanded:bg-surface-2",
        destructive:
          "border-out/30 bg-surface-2 text-out hover:bg-surface-3",
        link: "text-ink underline-offset-4 hover:underline",
      },
      size: {
        default: "h-10 px-4",
        xs: "h-7 rounded-[10px] px-2.5 text-xs",
        sm: "h-8 rounded-[12px] px-3 text-xs",
        lg: "h-12 px-5 text-[15px]",
        icon: "size-10",
        "icon-xs": "size-7 rounded-[10px]",
        "icon-sm": "size-8 rounded-[12px]",
        "icon-lg": "size-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends ButtonPrimitive.Props,
    VariantProps<typeof buttonVariants> {
  isLoading?: boolean;
  raised?: boolean;
}

function Button({
  className,
  variant = "default",
  size = "default",
  isLoading = false,
  raised = false,
  disabled,
  children,
  onPointerDown,
  onPointerUp,
  onPointerCancel,
  onPointerLeave,
  ...props
}: ButtonProps) {
  const [isPressed, setIsPressed] = useState(false);

  return (
    <ButtonPrimitive
      data-slot="button"
      disabled={disabled || isLoading}
      onPointerDown={(e) => {
        setIsPressed(true);
        onPointerDown?.(e);
      }}
      onPointerUp={(e) => {
        setIsPressed(false);
        onPointerUp?.(e);
      }}
      onPointerCancel={(e) => {
        setIsPressed(false);
        onPointerCancel?.(e);
      }}
      onPointerLeave={(e) => {
        setIsPressed(false);
        onPointerLeave?.(e);
      }}
      className={cn(
        buttonVariants({ variant, size }),
        raised && (isPressed ? "pressed" : "raised"),
        className,
      )}
      {...props}
    >
      {isLoading ? (
        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
      ) : null}
      {children}
    </ButtonPrimitive>
  );
}

export { Button, buttonVariants };
