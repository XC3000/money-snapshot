"use client";

import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { X } from "lucide-react";
import { cn } from "cn";
import { VAULT_REDUCED_TRANSITION, VAULT_SHEET_SPRING } from "@/lib/motion";

const Sheet = DialogPrimitive.Root;
const SheetTrigger = DialogPrimitive.Trigger;
const SheetClose = DialogPrimitive.Close;
const SheetTitle = DialogPrimitive.Title;
const SheetDescription = DialogPrimitive.Description;

interface SheetContentProps {
  open: boolean;
  children: React.ReactNode;
  className?: string;
  closeLabel?: string;
}

/**
 * Vault bottom sheet built on Base UI Dialog with spring slide-up and 40% backdrop blur.
 */
function SheetContent({
  open,
  children,
  className,
  closeLabel = "Close sheet",
}: SheetContentProps) {
  const prefersReducedMotion = useReducedMotion();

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
                className="fixed inset-0 z-50 bg-[rgb(11_11_13/0.4)] backdrop-blur-sm"
              />
            }
          />
          <DialogPrimitive.Popup
            render={
              <motion.div
                initial={
                  prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: "100%" }
                }
                animate={
                  prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }
                }
                exit={
                  prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: "100%" }
                }
                transition={
                  prefersReducedMotion
                    ? VAULT_REDUCED_TRANSITION
                    : VAULT_SHEET_SPRING
                }
                className={cn(
                  "fixed inset-x-0 bottom-0 z-50 mx-auto w-full max-w-md rounded-t-[var(--radius-card)] border-t border-line bg-surface-1 p-6 pb-8 outline-none",
                  className,
                )}
              />
            }
          >
            <DialogPrimitive.Close
              aria-label={closeLabel}
              className="absolute top-5 right-5 flex size-9 items-center justify-center rounded-full bg-surface-3 text-ink-2 transition-colors hover:text-ink"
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
    <div className={cn("mb-4 flex flex-col gap-1 pr-10", className)} {...props} />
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
