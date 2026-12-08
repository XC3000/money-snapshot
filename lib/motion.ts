import type { Transition } from "motion/react";

export const VAULT_EASE_OUT_SOFT = [0.22, 1, 0.36, 1] as const;

export const VAULT_PRESS_SPRING: Transition = {
  type: "spring",
  stiffness: 400,
  damping: 25,
};

export const VAULT_SHEET_SPRING: Transition = {
  type: "spring",
  stiffness: 300,
  damping: 30,
};

export const VAULT_REDUCED_TRANSITION: Transition = {
  duration: 0.15,
};

export const VAULT_CARD_DURATION = 0.4;
export const VAULT_CARD_STAGGER = 0.06;
export const VAULT_COUNTUP_DURATION_MS = 900;
