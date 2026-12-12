"use client";

import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { VAULT_REDUCED_TRANSITION, VAULT_SHEET_SPRING } from "@/lib/motion";

const Dialog = DialogPrimitive.Root;
const DialogTrigger = DialogPrimitive.Trigger;
const DialogClose = DialogPrimitive.Close;
const DialogTitle = DialogPrimitive.Title;
const DialogDescription = DialogPrimitive.Description;

interface DialogContentProps {
  open: boolean;
  children: React.ReactNode;
  className?: string;
  closeLabel?: string;
  /** Render above an already-open Sheet/Dialog (`z-[60]` instead of `z-50`). */
  elevated?: boolean;
}

function DialogContent({
  open,
  children,
  className,
  closeLabel = "Close dialog",
  elevated = false,
}: DialogContentProps) {
  const prefersReducedMotion = useReducedMotion();
  const zClass = elevated ? "z-[60]" : "z-50";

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
                className={cn(
                  "fixed inset-0 bg-black/40 backdrop-blur-xs dark:bg-black/60",
                  zClass,
                )}
              />
            }
          />
          <DialogPrimitive.Popup
            render={
              <motion.div
                initial={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0, scale: 0.96, y: 10 }
                }
                animate={
                  prefersReducedMotion
                    ? { opacity: 1 }
                    : { opacity: 1, scale: 1, y: 0 }
                }
                exit={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0, scale: 0.96, y: 10 }
                }
                transition={
                  prefersReducedMotion
                    ? VAULT_REDUCED_TRANSITION
                    : VAULT_SHEET_SPRING
                }
                className={cn(
                  "fixed top-1/2 left-1/2 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-3xl border border-border bg-card p-6 text-card-foreground inset-shadow-edge shadow-xl dark:shadow-black/50 outline-none",
                  zClass,
                  className,
                )}
              />
            }
          >
            <DialogPrimitive.Close
              aria-label={closeLabel}
              className="absolute top-4 right-4 flex size-8 items-center justify-center rounded-full bg-muted text-muted-foreground transition-colors hover:text-foreground"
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

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div className={cn("flex flex-col gap-1.5 pr-8", className)} {...props} />
  );
}

export {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogClose,
};
