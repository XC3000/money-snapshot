import {
  Banknote,
  Briefcase,
  Car,
  ChartLine,
  CreditCard,
  Film,
  Gift,
  GraduationCap,
  HeartPulse,
  Home,
  Landmark,
  Laptop,
  Percent,
  Plane,
  PlusCircle,
  Receipt,
  ShoppingBag,
  ShoppingBasket,
  Smartphone,
  Tag,
  TrendingUp,
  UtensilsCrossed,
  Zap,
  type LucideIcon,
} from "lucide-react";
import type { AccountType } from "@/lib/types/finance";

export const CATEGORY_ICON_MAP: Record<string, LucideIcon> = {
  utensils: UtensilsCrossed,
  "shopping-basket": ShoppingBasket,
  basket: ShoppingBasket,
  home: Home,
  house: Home,
  car: Car,
  "shopping-bag": ShoppingBag,
  bag: ShoppingBag,
  receipt: Receipt,
  zap: Zap,
  "heart-pulse": HeartPulse,
  heart: HeartPulse,
  film: Film,
  plane: Plane,
  "graduation-cap": GraduationCap,
  tag: Tag,
  briefcase: Briefcase,
  laptop: Laptop,
  percent: Percent,
  gift: Gift,
  "plus-circle": PlusCircle,
  trending: TrendingUp,
  circle: Tag,
};

export function getCategoryIcon(icon?: string | null): LucideIcon {
  if (!icon) return Tag;
  return CATEGORY_ICON_MAP[icon] ?? Tag;
}

export const CATEGORY_PALETTE = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
  "var(--chart-6)",
  "var(--chart-7)",
  "var(--chart-8)",
] as const;

const LEGACY_COLOR_BY_ICON: Record<string, string> = {
  utensils: "var(--chart-3)",
  "shopping-basket": "var(--chart-1)",
  home: "var(--chart-4)",
  car: "var(--chart-5)",
  "shopping-bag": "var(--chart-7)",
  receipt: "var(--chart-2)",
  "heart-pulse": "var(--chart-3)",
  film: "var(--chart-8)",
  plane: "var(--chart-4)",
  "graduation-cap": "var(--chart-6)",
  briefcase: "var(--chart-1)",
  laptop: "var(--chart-6)",
  percent: "var(--chart-2)",
  gift: "var(--chart-7)",
};

export function resolveCategoryColor(
  color?: string | null,
  icon?: string | null,
  index = 0,
): string {
  if (color && (color.startsWith("var(") || color.startsWith("oklch("))) {
    return color;
  }
  if (icon && LEGACY_COLOR_BY_ICON[icon]) {
    return LEGACY_COLOR_BY_ICON[icon];
  }
  return CATEGORY_PALETTE[index % CATEGORY_PALETTE.length];
}

export const ACCOUNT_TYPE_META: Record<
  AccountType,
  { label: string; icon: LucideIcon; color: string }
> = {
  bank: { label: "Bank", icon: Landmark, color: "var(--chart-1)" },
  cash: { label: "Cash", icon: Banknote, color: "var(--chart-6)" },
  card: { label: "Card", icon: CreditCard, color: "var(--chart-3)" },
  upi_wallet: { label: "UPI wallet", icon: Smartphone, color: "var(--chart-4)" },
  investment: { label: "Investment", icon: ChartLine, color: "var(--chart-2)" },
};
