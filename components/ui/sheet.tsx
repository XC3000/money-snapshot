"use client";

import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { VAULT_REDUCED_TRANSITION, VAULT_SHEET_SPRING } from "@/lib/motion";

const Sheet = DialogPrimitive.Root;
const SheetTrigger = DialogPrimitive.Trigger;
const SheetClose = DialogPrimitive.Close;
const SheetTitle = DialogPrimitive.Title;
const SheetDescription = DialogPrimitive.Description;

interface SheetContentProps {
  open: boolean;
  children: React.ReactNode;
  side?: "right" | "bottom";
  className?: string;
  closeLabel?: string;
}

function SheetContent({
  open,
  children,
  side = "right",
  className,
  closeLabel = "Close sheet",
}: SheetContentProps) {
  const prefersReducedMotion = useReducedMotion();

  const motionProps =
    side === "bottom"
      ? {
          initial: prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: "100%" },
          animate: prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 },
          exit: prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: "100%" },
        }
      : {
          initial: prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: "100%" },
          animate: prefersReducedMotion ? { opacity: 1 } : { opacity: 1, x: 0 },
          exit: prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: "100%" },
        };

  return (
    <AnimatePresence>
      {open ? (
        <DialogPrimitive.Portal keepMounted>
          <DialogPrimitive.Backdrop
            render={
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={VAULT_REDUCED_TRANSITION}
                className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs dark:bg-black/60"
              />
            }
          />
          <DialogPrimitive.Popup
            render={
              <motion.div
                {...motionProps}
                transition={
                  prefersReducedMotion
                    ? VAULT_REDUCED_TRANSITION
                    : VAULT_SHEET_SPRING
                }
                className={cn(
                  side === "bottom"
                    ? "fixed inset-x-0 bottom-0 z-50 mx-auto w-full max-w-md rounded-t-3xl border-t border-border bg-card p-6 pb-8 text-card-foreground inset-shadow-edge shadow-xl dark:shadow-black/50 outline-none"
                    : "fixed inset-y-0 right-0 z-50 flex w-[80%] flex-col rounded-l-2xl border-l border-border bg-card text-card-foreground shadow-2xl dark:shadow-black/50 outline-none sm:w-full sm:max-w-md sm:rounded-none",
                  className,
                )}
              />
            }
          >
            <DialogPrimitive.Close
              aria-label={closeLabel}
              className="absolute top-4 right-4 z-10 flex size-8 items-center justify-center rounded-full bg-muted text-muted-foreground transition-colors hover:text-foreground"
            >
              <X className="size-4" aria-hidden="true" />
            </DialogPrimitive.Close>
            {children}
          </DialogPrimitive.Popup>
        </DialogPrimitive.Portal>
      ) : null}
    </AnimatePresence>
  );
}

function SheetHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div className={cn("flex flex-col gap-1 p-4 pr-12", className)} {...props} />
  );
}

export {
  Sheet,
  SheetTrigger,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetClose,
};
