"use server";

import { updateTag } from "next/cache";
import { userTags } from "@/lib/data/cache-tags";
import { createClient } from "@/lib/supabase/server";
import {
  onboardingSchema,
  type OnboardingInput,
} from "@/lib/validation/onboarding";

export interface OnboardingActionResult {
  ok: boolean;
  error?: string;
}

export async function completeOnboardingAction(
  input: OnboardingInput,
): Promise<OnboardingActionResult> {
  const parsed = onboardingSchema.safeParse(input);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return {
      ok: false,
      error: firstIssue?.message ?? "Please check your onboarding details.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { ok: false, error: "You must be signed in to continue." };
  }

  const { error: profileError } = await supabase
    .from("profiles")
    .upsert(
      {
        user_id: user.id,
        display_name: parsed.data.displayName,
      },
      { onConflict: "user_id" },
    );

  if (profileError) {
    return {
      ok: false,
      error:
        profileError.code === "PGRST205"
          ? "Database tables are not created yet. Run supabase/migrations/0001_initial_schema.sql in your Supabase SQL Editor first."
          : profileError.message,
    };
  }

  if (parsed.data.accounts.length > 0) {
    const { error: accountsError } = await supabase.from("accounts").insert(
      parsed.data.accounts.map((acc) => ({
        user_id: user.id,
        name: acc.name,
        type: acc.type,
        opening_balance: acc.openingBalance,
      })),
    );

    if (accountsError) {
      return {
        ok: false,
        error: accountsError.message,
      };
    }
  }

  updateTag(userTags.shell(user.id));
  updateTag(userTags.profile(user.id));
  updateTag(userTags.accounts(user.id));
  updateTag(userTags.categories(user.id));

  return { ok: true };
}
