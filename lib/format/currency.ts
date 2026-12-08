const inrFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export interface INRParts {
  sign: "" | "+" | "-";
  currency: string;
  whole: string;
  paise: string;
  formatted: string;
}

/**
 * Formats an amount in Indian Rupees (`en-IN` lakh/crore grouping) and splits
 * the integer and paise parts so paise can be styled smaller in secondary ink.
 */
export function formatINRParts(
  amount: number,
  options?: { showPlusSign?: boolean },
): INRParts {
  const isNegative = amount < 0;
  const abs = Math.abs(amount);
  const formatted = inrFormatter.format(abs);
  const dotIndex = formatted.lastIndexOf(".");
  const rawWhole = dotIndex === -1 ? formatted : formatted.slice(0, dotIndex);
  const paise = dotIndex === -1 ? ".00" : formatted.slice(dotIndex);
  const currency = rawWhole.startsWith("₹") ? "₹" : "";
  const whole = currency ? rawWhole.slice(1) : rawWhole;

  const sign: "" | "+" | "-" = isNegative
    ? "-"
    : options?.showPlusSign && amount > 0
      ? "+"
      : "";

  return {
    sign,
    currency,
    whole,
    paise,
    formatted: `${sign}${formatted}`,
  };
}

export function formatINR(
  amount: number,
  options?: { showPlusSign?: boolean },
): string {
  return formatINRParts(amount, options).formatted;
}

/**
 * Formats large INR values in compact Indian notation for chart axes/labels
 * (e.g. ₹1.2L, ₹3.4Cr, ₹45K).
 */
export function formatINRCompact(amount: number): string {
  const sign = amount < 0 ? "-" : "";
  const abs = Math.abs(amount);

  if (abs >= 1_00_00_000) {
    const val = (abs / 1_00_00_000).toFixed(1).replace(/\.0$/, "");
    return `${sign}₹${val}Cr`;
  }
  if (abs >= 1_00_000) {
    const val = (abs / 1_00_000).toFixed(1).replace(/\.0$/, "");
    return `${sign}₹${val}L`;
  }
  if (abs >= 1_000) {
    const val = (abs / 1_000).toFixed(1).replace(/\.0$/, "");
    return `${sign}₹${val}K`;
  }
  return `${sign}₹${Math.round(abs)}`;
}
