"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArchiveRestore,
  CheckCheck,
  ChevronRight,
  Link2,
  Mail,
  Pencil,
  Plus,
  Trash2,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import {
  deletePersonAction,
  settleAllForPersonAction,
  toggleArchivePersonAction,
} from "@/lib/actions/people";
import { formatINR } from "@/lib/format/currency";
import { extractErrorReason } from "@/lib/format/error";
import type { PersonRecord, PersonSpendSummary } from "@/lib/types/finance";
import { Button } from "@/components/ui/button";
import { CountUp } from "@/components/ui/count-up";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { useQuickAdd } from "@/components/features/transactions/quick-add-provider";
import { PersonAvatar } from "./person-avatar";
import { PersonForm } from "./person-form";
import { SettleAllDialog, type SettleAllTarget } from "./settle-all-dialog";

const EMPTY_SUMMARY: Omit<PersonSpendSummary, "person_id"> = {
  expense_count: 0,
  shared_total: 0,
  share_total: 0,
  outstanding: 0,
  last_tagged_on: null,
};

export function PeopleView({
  summaries,
}: {
  summaries: PersonSpendSummary[];
}) {
  const router = useRouter();
  const { people, upsertPersonLocal, removePersonLocal } = useQuickAdd();
  const [editing, setEditing] = useState<PersonRecord | "new" | null>(null);
  const [settlingTarget, setSettlingTarget] = useState<SettleAllTarget | null>(
    null,
  );
  const [isSettlingAll, setIsSettlingAll] = useState(false);

  const summaryById = useMemo(() => {
    const map = new Map<string, PersonSpendSummary>();
    summaries.forEach((s) => map.set(s.person_id, s));
    return map;
  }, [summaries]);

  const active = useMemo(
    () =>
      people
        .filter((p) => !p.archived)
        .sort(
          (a, b) =>
            (summaryById.get(b.id)?.shared_total ?? 0) -
              (summaryById.get(a.id)?.shared_total ?? 0) ||
            a.name.localeCompare(b.name),
        ),
    [people, summaryById],
  );
  const archived = people.filter((p) => p.archived);

  const totalOutstanding = summaries.reduce((s, r) => s + r.outstanding, 0);
  const totalShared = summaries.reduce((s, r) => s + r.share_total, 0);

  async function setArchived(person: PersonRecord, next: boolean) {
    upsertPersonLocal({ ...person, archived: next });
    const res = await toggleArchivePersonAction(person.id, next);
    if (!res.ok) {
      upsertPersonLocal(person);
      toast.error(res.error ?? "Could not update person.");
      return;
    }
    toast(next ? `${person.name} archived` : `${person.name} restored`);
  }

  async function remove(person: PersonRecord) {
    removePersonLocal(person.id);
    const res = await deletePersonAction(person.id);
    if (!res.ok) {
      upsertPersonLocal(person);
      toast.error(res.error ?? "Could not delete person.");
      return;
    }
    if (res.archived) {
      upsertPersonLocal({ ...person, archived: true });
      toast(`${person.name} is tagged on expenses, so they were archived instead.`);
    } else {
      toast(`${person.name} deleted`);
    }
  }

  async function confirmSettleAll() {
    if (!settlingTarget) return;
    const person = settlingTarget.person;
    setIsSettlingAll(true);
    try {
      const res = await settleAllForPersonAction(person.id);
      if (!res.ok) {
        toast.error(res.error ?? "Could not settle.");
        return;
      }
      setSettlingTarget(null);
      toast.success(
        res.count
          ? `Settled ${res.count} ${res.count === 1 ? "share" : "shares"} with ${person.name}`
          : `Nothing outstanding with ${person.name}`,
      );
      router.refresh();
    } catch (err) {
      toast.error(extractErrorReason(err, "Could not settle."));
    } finally {
      setIsSettlingAll(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={`${active.length} ${active.length === 1 ? "person" : "people"}`}
        title="People"
        action={
          <Button
            onClick={() => setEditing("new")}
            size="lg"
            className="press h-10 rounded-full px-4"
          >
            <Plus className="size-4" aria-hidden="true" />
            Add person
          </Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2">
        <div
          className="flex flex-col gap-1 rounded-2xl p-4"
          style={{
            background: "color-mix(in oklch, var(--income) 14%, transparent)",
          }}
        >
          <span className="text-sm text-muted-foreground">Owed to you</span>
          <CountUp
            value={totalOutstanding}
            className="font-heading text-2xl font-semibold text-income"
          />
        </div>
        <div className="flex flex-col gap-1 rounded-2xl bg-muted p-4">
          <span className="text-sm text-muted-foreground">
            Total shares tagged (all time)
          </span>
          <CountUp
            value={totalShared}
            className="font-heading text-2xl font-semibold"
          />
        </div>
      </div>

      {active.length === 0 ? (
        <EmptyState
          icon={<Users className="size-6" aria-hidden="true" />}
          title="No people yet"
          message="Add friends, family or flatmates, then tag them on expenses with their share."
          ctaLabel="Add your first person"
          onAction={() => setEditing("new")}
        />
      ) : (
        <ul className="stagger grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {active.map((p) => (
            <PersonCard
              key={p.id}
              person={p}
              summary={summaryById.get(p.id)}
              onEdit={() => setEditing(p)}
              onDelete={() => remove(p)}
              onSettleAll={() =>
                setSettlingTarget({
                  person: p,
                  outstandingAmount: summaryById.get(p.id)?.outstanding ?? 0,
                })
              }
            />
          ))}
        </ul>
      )}

      {archived.length > 0 ? (
        <details className="group rounded-2xl border border-border bg-card p-4">
          <summary className="cursor-pointer list-none font-heading text-sm font-semibold marker:hidden">
            Archived ({archived.length})
          </summary>
          <ul className="mt-3 flex flex-col gap-2">
            {archived.map((p) => (
              <li
                key={p.id}
                className="flex items-center justify-between gap-3 rounded-xl bg-muted px-3 py-2 text-sm"
              >
                <Link
                  href={`/people/${p.id}`}
                  className="text-muted-foreground hover:underline"
                >
                  {p.name}
                </Link>
                <button
                  type="button"
                  onClick={() => setArchived(p, false)}
                  className="press inline-flex items-center gap-1.5 font-medium text-primary hover:underline"
                >
                  <ArchiveRestore className="size-4" aria-hidden="true" />
                  Restore
                </button>
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      <Dialog
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
      >
        <DialogContent open={editing !== null} className="sm:max-w-md">
          {editing !== null ? (
            <PersonForm
              key={editing === "new" ? "new" : editing.id}
              person={editing === "new" ? null : editing}
              onSaved={(saved) => {
                upsertPersonLocal(saved);
                setEditing(null);
              }}
            />
          ) : null}
        </DialogContent>
      </Dialog>

      <SettleAllDialog
        target={settlingTarget}
        pending={isSettlingAll}
        onCancel={() => setSettlingTarget(null)}
        onConfirm={() => void confirmSettleAll()}
      />
    </div>
  );
}

function PersonCard({
  person,
  summary,
  onEdit,
  onDelete,
  onSettleAll,
}: {
  person: PersonRecord;
  summary?: PersonSpendSummary;
  onEdit: () => void;
  onDelete: () => void;
  onSettleAll: () => void;
}) {
  const s = summary ?? { person_id: person.id, ...EMPTY_SUMMARY };

  return (
    <li className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5">
      <div className="flex items-start justify-between gap-3">
        <Link
          href={`/people/${person.id}`}
          className="press group flex min-w-0 items-center gap-3"
        >
          <PersonAvatar name={person.name} seed={person.id} />
          <div className="flex min-w-0 flex-col">
            <span className="flex items-center gap-1 truncate font-medium group-hover:underline">
              {person.name}
              <ChevronRight
                className="size-3.5 text-muted-foreground"
                aria-hidden="true"
              />
              {person.linked_user_id ? (
                <span
                  className="ml-1 inline-flex shrink-0 items-center gap-0.5 rounded-full bg-secondary px-1.5 py-0.5 text-[10px] font-semibold text-secondary-foreground"
                  title="On Paisa: you're in each other's people"
                >
                  <Link2 className="size-2.5" aria-hidden="true" />
                  On Paisa
                </span>
              ) : null}
            </span>
            <span className="flex items-center gap-1 truncate text-xs text-muted-foreground">
              {person.email ? (
                <>
                  <Mail className="size-3" aria-hidden="true" />
                  {person.email}
                </>
              ) : (
                "No email"
              )}
            </span>
          </div>
        </Link>
        <div className="flex gap-1">
          <button
            type="button"
            onClick={onEdit}
            aria-label={`Edit ${person.name}`}
            className="press flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <Pencil className="size-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onDelete}
            aria-label={`Delete ${person.name}`}
            className="press flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-destructive"
          >
            <Trash2 className="size-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <dl className="grid grid-cols-3 gap-2 text-xs">
        <div className="flex flex-col gap-0.5">
          <dt className="text-muted-foreground">Expenses</dt>
          <dd className="num text-sm font-medium tabular-nums">
            {s.expense_count}
          </dd>
        </div>
        <div className="flex flex-col gap-0.5">
          <dt className="text-muted-foreground">Spent together</dt>
          <dd className="num text-sm font-medium tabular-nums">
            {formatINR(s.shared_total)}
          </dd>
        </div>
        <div className="flex flex-col gap-0.5">
          <dt className="text-muted-foreground">Their share</dt>
          <dd className="num text-sm font-medium tabular-nums">
            {formatINR(s.share_total)}
          </dd>
          {(s.returned_total ?? 0) > 0 ? (
            <dd className="text-[11px] text-muted-foreground tabular-nums">
              −{formatINR(s.returned_total ?? 0)} ret
            </dd>
          ) : null}
        </div>
      </dl>

      <div className="flex items-center justify-between gap-3 rounded-xl bg-muted px-3 py-2">
        <div className="flex flex-col">
          <span className="text-xs text-muted-foreground">Owes you</span>
          <span
            className={
              s.outstanding > 0
                ? "num font-heading text-lg font-semibold text-income tabular-nums"
                : "num font-heading text-lg font-semibold text-muted-foreground tabular-nums"
            }
          >
            {formatINR(s.outstanding)}
          </span>
        </div>
        {s.outstanding > 0 ? (
          <Button
            variant="outline"
            size="sm"
            onClick={onSettleAll}
            className="press rounded-full"
          >
            <CheckCheck className="size-4" aria-hidden="true" />
            Settle all
          </Button>
        ) : (
          <span className="text-xs text-muted-foreground">All settled</span>
        )}
      </div>
    </li>
  );
}
