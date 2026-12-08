import { cn } from "cn";

type SkeletonProps = React.HTMLAttributes<HTMLDivElement>;

/**
 * Vault loading skeleton rendered with `--color-surface-2` and a subtle shimmer.
 */
export function Skeleton({ className, ...props }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={cn("vault-skeleton rounded-[var(--radius-btn)]", className)}
      {...props}
    />
  );
}
