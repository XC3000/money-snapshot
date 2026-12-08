"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  Archive,
  ArchiveRestore,
  Landmark,
  Loader2,
  Pencil,
  Plus,
} from "lucide-react";
import { toast } from "sonner";
import {
  saveAccountAction,
  toggleArchiveAccountAction,
} from "@/lib/actions/accounts";
import { formatINR } from "@/lib/format/currency";
import { ACCOUNT_TYPE_META } from "@/lib/format/icons";
import type { AccountRecord, AccountType } from "@/lib/types/finance";
import { cn } from "@/lib/utils";
import { accountTypeValues } from "@/lib/validation/onboarding";
import { saveAccountSchema } from "@/lib/validation/accounts";
import { Button } from "@/components/ui/button";
import { CountUp } from "@/components/ui/count-up";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { NativeSelect } from "@/components/ui/fields";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/page-header";

export function AccountsView({
  initialAccounts,
}: {
  initialAccounts: AccountRecord[];
}) {
  const router = useRouter();
  const [accounts, setAccounts] = useState<AccountRecord[]>(initialAccounts);
  const [editing, setEditing] = useState<AccountRecord | "new" | null>(null);

  const active = accounts.filter((a) => !a.archived);
  const archived = accounts.filter((a) => a.archived);

  const assets = active.reduce(
    (sum, a) => sum + Math.max(0, a.current_balance),
    0,
  );
  const liabilities = active.reduce(
    (sum, a) => sum + Math.min(0, a.current_balance),
    0,
  );

  async function toggleArchive(account: AccountRecord) {
    const nextArchived = !account.archived;
    setAccounts((prev) =>
      prev.map((a) =>
        a.id === account.id ? { ...a, archived: nextArchived } : a,
      ),
    );

    const res = await toggleArchiveAccountAction(account.id, nextArchived);
    if (!res.ok) {
      setAccounts((prev) =>
        prev.map((a) =>
          a.id === account.id ? { ...a, archived: account.archived } : a,
        ),
      );
      toast.error(res.error ?? "Could not update account.");
      return;
    }

    router.refresh();
    toast(
      nextArchived ? `${account.name} archived` : `${account.name} restored`,
      {
        action: {
          label: "Undo",
          onClick: async () => {
            setAccounts((prev) =>
              prev.map((a) =>
                a.id === account.id ? { ...a, archived: account.archived } : a,
              ),
            );
            await toggleArchiveAccountAction(account.id, account.archived);
            router.refresh();
          },
        },
      },
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={`${active.length} active accounts`}
        title="Accounts"
        action={
          <Button
            onClick={() => setEditing("new")}
            size="lg"
            className="press h-10 rounded-full px-4"
          >
            <Plus className="size-4" aria-hidden="true" />
            Add account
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
          <span className="text-sm text-muted-foreground">Assets</span>
          <CountUp
            value={assets}
            className="font-heading text-2xl font-semibold text-income"
          />
        </div>
        <div
          className="flex flex-col gap-1 rounded-2xl p-4"
          style={{
            background: "color-mix(in oklch, var(--expense) 12%, transparent)",
          }}
        >
          <span className="text-sm text-muted-foreground">Owed on cards</span>
          <CountUp
            value={Math.abs(liabilities)}
            className="font-heading text-2xl font-semibold text-expense"
          />
        </div>
      </div>

      {active.length === 0 ? (
        <EmptyState
          icon={<Landmark className="size-6" aria-hidden="true" />}
          title="No accounts yet"
          message="Add a bank, UPI wallet, cash, card, or investment account to start recording transactions."
          ctaLabel="Add your first account"
          onAction={() => setEditing("new")}
        />
      ) : (
        <ul className="stagger grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {active.map((a) => (
            <AccountCard
              key={a.id}
              account={a}
              onEdit={() => setEditing(a)}
              onArchive={() => toggleArchive(a)}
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
            {archived.map((a) => (
              <li
                key={a.id}
                className="flex items-center justify-between gap-3 rounded-xl bg-muted px-3 py-2 text-sm"
              >
                <span className="text-muted-foreground">{a.name}</span>
                <button
                  type="button"
                  onClick={() => toggleArchive(a)}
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
            <AccountForm
              key={editing === "new" ? "new" : editing.id}
              account={editing === "new" ? null : editing}
              onSaved={(saved) => {
                setAccounts((prev) => {
                  const exists = prev.some((x) => x.id === saved.id);
                  if (exists) {
                    return prev.map((x) => (x.id === saved.id ? saved : x));
                  }
                  return [...prev, saved];
                });
                setEditing(null);
                router.refresh();
              }}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function AccountCard({
  account,
  onEdit,
  onArchive,
}: {
  account: AccountRecord;
  onEdit: () => void;
  onArchive: () => void;
}) {
  const meta = ACCOUNT_TYPE_META[account.type] ?? ACCOUNT_TYPE_META.bank;
  const Icon = meta.icon;

  return (
    <li className="flex flex-col gap-5 rounded-2xl border border-border bg-card p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span
            className="flex size-11 items-center justify-center rounded-xl"
            style={{
              background: `color-mix(in oklch, ${meta.color} 24%, transparent)`,
              color: meta.color,
            }}
            aria-hidden="true"
          >
            <Icon className="size-5" />
          </span>
          <div className="flex flex-col">
            <span className="font-medium">{account.name}</span>
            <span className="text-xs text-muted-foreground">{meta.label}</span>
          </div>
        </div>
        <div className="flex gap-1">
          <button
            type="button"
            onClick={onEdit}
            aria-label={`Edit ${account.name}`}
            className="press flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <Pencil className="size-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onArchive}
            aria-label={`Archive ${account.name}`}
            className="press flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <Archive className="size-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="flex items-end justify-between gap-3">
        <div className="flex flex-col">
          <span className="text-xs text-muted-foreground">Current balance</span>
          <CountUp
            value={account.current_balance}
            className={cn(
              "font-heading text-2xl font-semibold",
              account.current_balance < 0 && "text-expense",
            )}
          />
        </div>
        <span className="text-xs text-muted-foreground tabular-nums">
          Opened at {formatINR(account.opening_balance)}
        </span>
      </div>
    </li>
  );
}

function AccountForm({
  account,
  onSaved,
}: {
  account: AccountRecord | null;
  onSaved: (acc: AccountRecord) => void;
}) {
  const [name, setName] = useState(account?.name ?? "");
  const [type, setType] = useState<AccountType>(account?.type ?? "bank");
  const [opening, setOpening] = useState(
    account ? String(account.opening_balance) : "",
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const parsed = saveAccountSchema.safeParse({
      id: account?.id,
      name,
      type,
      openingBalance: opening === "" ? 0 : Number(opening),
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check account details.");
      return;
    }

    setPending(true);
    try {
      const res = await saveAccountAction(parsed.data);
      if (!res.ok || !res.account) {
        setError(res.error ?? "Could not save account.");
        toast.error(res.error ?? "Could not save account.");
        return;
      }

      toast.success(
        account
          ? `${res.account.name} updated`
          : `${res.account.name} added`,
      );
      onSaved(res.account);
    } catch {
      const msg = "Something went wrong while saving.";
      setError(msg);
      toast.error(msg);
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle className="font-heading">
          {account ? "Edit account" : "Add account"}
        </DialogTitle>
        <DialogDescription>
          Bank, cash, card, UPI wallet or investments.
        </DialogDescription>
      </DialogHeader>

      <div className="flex flex-col gap-2">
        <Label htmlFor="acc-name">Name</Label>
        <Input
          id="acc-name"
          autoFocus
          value={name}
          maxLength={40}
          onChange={(e) => setName(e.target.value)}
          placeholder="Axis Savings"
          className="h-10"
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-2">
          <Label htmlFor="acc-type">Type</Label>
          <NativeSelect
            id="acc-type"
            value={type}
            onChange={(e) => setType(e.target.value as AccountType)}
          >
            {accountTypeValues.map((t) => (
              <option key={t} value={t}>
                {ACCOUNT_TYPE_META[t].label}
              </option>
            ))}
          </NativeSelect>
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="acc-open">Opening balance (₹)</Label>
          <Input
            id="acc-open"
            inputMode="decimal"
            value={opening}
            onChange={(e) =>
              setOpening(e.target.value.replace(/[^-\d.]/g, ""))
            }
            placeholder="0"
            className="h-10 tabular-nums"
          />
        </div>
      </div>

      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}

      <div className="flex justify-end pt-2">
        <Button type="submit" disabled={pending} className="press h-10 px-5">
          {pending ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : null}
          {account ? "Save changes" : "Add account"}
        </Button>
      </div>
    </form>
  );
}
