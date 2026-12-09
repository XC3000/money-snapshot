import { PiggyBank, ShieldCheck, Sparkles, type LucideIcon } from "lucide-react";
import type { SplitBucket } from "@/lib/types/budget-split";

export const SPLIT_BUCKET_ICONS: Record<SplitBucket, LucideIcon> = {
  needs: ShieldCheck,
  wants: Sparkles,
  savings: PiggyBank,
};
