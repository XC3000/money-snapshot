import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "./server";

export interface AuthenticatedSession {
  userId: string;
  email: string | null;
  accessToken: string;
}

/**
 * Deduplicated per-request auth helper for Server Components.
 * Uses local JWT signature verification (`getClaims()`) + cookie session read
 * (`getSession()`) at most once across layout + page renders.
 */
export const getOptionalAuthSession = cache(
  async (): Promise<AuthenticatedSession | null> => {
    const supabase = await createClient();
    const { data: claimsData, error: claimsError } =
      await supabase.auth.getClaims();

    const userId = claimsData?.claims?.sub;
    if (claimsError || !userId) {
      return null;
    }

    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session?.access_token) {
      return null;
    }

    const emailClaim =
      typeof claimsData.claims.email === "string"
        ? claimsData.claims.email
        : (session.user?.email ?? null);

    return {
      userId,
      email: emailClaim,
      accessToken: session.access_token,
    };
  },
);

export async function requireAuthSession(): Promise<AuthenticatedSession> {
  const session = await getOptionalAuthSession();
  if (!session) {
    redirect("/login");
  }
  return session;
}
