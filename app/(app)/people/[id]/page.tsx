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
import type {
  PersonRecord,
  TransactionReturn,
  TransactionShare,
  TransactionShareSettlement,
} from "@/lib/types/finance";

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
    created_at: string;
    transaction_people?: {
      person_id: string;
      share_amount: number | string;
      settled_at: string | null;
    }[] | null;
    transaction_returns?: {
      id: string;
      account_id: string;
      amount: number | string;
      occurred_at: string;
      note: string | null;
      transaction_return_shares?: {
        person_id: string;
        amount: number | string;
      }[] | null;
    }[] | null;
    transaction_share_settlements?: {
      id: string;
      person_id: string;
      amount: number | string;
      settled_at: string;
      note: string | null;
    }[] | null;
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
        "share_amount, settled_at, transactions(id, title, amount, occurred_on, category_id, account_id, created_at, transaction_people(person_id, share_amount, settled_at), transaction_returns(id, account_id, amount, occurred_at, note, transaction_return_shares(person_id, amount)), transaction_share_settlements(id, person_id, amount, settled_at, note))",
      )
      .eq("user_id", session.userId)
      .eq("person_id", id),
  ]);

  if (!personRes.data) notFound();

  const rows: PersonExpenseRow[] = ((sharesRes.data ?? []) as unknown as RawRow[])
    .filter((r) => r.transactions)
    .map((r) => {
      const tx = r.transactions!;
      const allShares: TransactionShare[] = (tx.transaction_people ?? []).map(
        (s) => ({
          person_id: s.person_id,
          share_amount: Number(s.share_amount),
          settled_at: s.settled_at,
        }),
      );
      const returns: TransactionReturn[] = (tx.transaction_returns ?? [])
        .map((ret) => ({
          id: ret.id,
          account_id: ret.account_id,
          amount: Number(ret.amount),
          occurred_at: ret.occurred_at,
          note: ret.note,
          allocations: (ret.transaction_return_shares ?? []).map((a) => ({
            person_id: a.person_id,
            amount: Number(a.amount),
          })),
        }))
        .sort((a, b) => a.occurred_at.localeCompare(b.occurred_at));
      const settlements: TransactionShareSettlement[] = (
        tx.transaction_share_settlements ?? []
      )
        .filter((s) => s.person_id === id)
        .map((s) => ({
          id: s.id,
          person_id: s.person_id,
          amount: Number(s.amount),
          settled_at: s.settled_at,
          note: s.note,
        }))
        .sort((a, b) => a.settled_at.localeCompare(b.settled_at));

      return {
        transaction_id: tx.id,
        title: tx.title,
        amount: Number(tx.amount),
        occurred_on: tx.occurred_on,
        created_at: tx.created_at,
        category_id: tx.category_id,
        account_id: tx.account_id,
        share_amount: Number(r.share_amount),
        settled_at: r.settled_at,
        all_shares: allShares,
        returns,
        settlements,
      };
    })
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
