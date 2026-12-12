import { Suspense } from "react";
import { notFound } from "next/navigation";
import { requireAuthSession } from "@/lib/supabase/auth-context";
import { createClient } from "@/lib/supabase/server";
import { getSharedWithMe } from "@/lib/data/shared-with-me";
import {
  PersonDetailView,
  type PersonExpenseRow,
} from "@/components/features/people/person-detail-view";
import { Skeleton } from "@/components/ui/skeleton";
import type { PersonRecord } from "@/lib/types/finance";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface RawRow {
  share_amount: number | string;
  settled_at: string | null;
  transactions: {
    id: string;
    title: string | null;
    amount: number | string;
    occurred_on: string;
    category_id: string | null;
    account_id: string;
  } | null;
}

async function PersonData({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, session] = await Promise.all([params, requireAuthSession()]);
  if (!UUID_RE.test(id)) notFound();

  const supabase = await createClient();
  const [personRes, sharesRes] = await Promise.all([
    supabase
      .from("people")
      .select("id, name, email, archived, created_at, linked_user_id")
      .eq("id", id)
      .eq("user_id", session.userId)
      .maybeSingle(),
    supabase
      .from("transaction_people")
      .select(
        "share_amount, settled_at, transactions(id, title, amount, occurred_on, category_id, account_id)",
      )
      .eq("user_id", session.userId)
      .eq("person_id", id),
  ]);

  if (!personRes.data) notFound();

  const rows: PersonExpenseRow[] = ((sharesRes.data ?? []) as unknown as RawRow[])
    .filter((r) => r.transactions)
    .map((r) => ({
      transaction_id: r.transactions!.id,
      title: r.transactions!.title,
      amount: Number(r.transactions!.amount),
      occurred_on: r.transactions!.occurred_on,
      category_id: r.transactions!.category_id,
      account_id: r.transactions!.account_id,
      share_amount: Number(r.share_amount),
      settled_at: r.settled_at,
    }))
    .sort((a, b) => b.occurred_on.localeCompare(a.occurred_on));

  const person = personRes.data as PersonRecord;
  // For a linked person, also show the expenses *they* tagged me on, so the
  // page can show one two-way balance.
  const theirShares = person.linked_user_id
    ? (await getSharedWithMe()).filter(
        (r) => r.owner_id === person.linked_user_id,
      )
    : [];

  return (
    <PersonDetailView person={person} rows={rows} theirShares={theirShares} />
  );
}

export default function PersonPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-4">
          <Skeleton className="h-12 w-48" />
          <Skeleton className="h-24 rounded-2xl" />
          <Skeleton className="h-64 rounded-2xl" />
        </div>
      }
    >
      <PersonData params={params} />
    </Suspense>
  );
}
