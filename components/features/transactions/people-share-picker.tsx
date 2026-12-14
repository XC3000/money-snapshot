"use client";

import { useMemo, useState } from "react";
import { Divide, Plus, Search, UserPlus, X } from "lucide-react";
import { formatINR } from "@/lib/format/currency";
import type { PersonRecord } from "@/lib/types/finance";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { PersonAvatar } from "@/components/features/people/person-avatar";
import { PersonForm } from "@/components/features/people/person-form";
import { useQuickAdd } from "./quick-add-provider";

export interface ShareDraft {
  personId: string;
  /** Raw input string so partially-typed decimals survive re-renders. */
  amount: string;
}

export function sharesTotal(shares: ShareDraft[]) {
  return shares.reduce((sum, s) => sum + (Number(s.amount) || 0), 0);
}

/**
 * Tag people on an expense with a custom share each. Inline search (no nested
 * popover inside the sheet), "Add person" creates a contact on the fly, and
 * "Split equally" divides the total between you and everyone tagged.
 */
export function PeopleSharePicker({
  total,
  value,
  onChange,
}: {
  total: number;
  value: ShareDraft[];
  onChange: (next: ShareDraft[]) => void;
}) {
  const { people, upsertPersonLocal } = useQuickAdd();
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);
  const [creating, setCreating] = useState<string | null>(null);

  const byId = useMemo(() => {
    const map = new Map<string, PersonRecord>();
    people.forEach((p) => map.set(p.id, p));
    return map;
  }, [people]);

  const selectedIds = useMemo(
    () => new Set(value.map((v) => v.personId)),
    [value],
  );

  const trimmed = query.trim();
  const suggestions = useMemo(() => {
    const q = trimmed.toLowerCase();
    return people
      .filter((p) => !p.archived && !selectedIds.has(p.id))
      .filter(
        (p) =>
          !q ||
          p.name.toLowerCase().includes(q) ||
          (p.email ?? "").includes(q),
      )
      .slice(0, 6);
  }, [people, selectedIds, trimmed]);

  const exactMatch = people.some(
    (p) => p.name.trim().toLowerCase() === trimmed.toLowerCase(),
  );

  const othersTotal = sharesTotal(value);
  const yourShare = Math.max(0, total - othersTotal);
  const overBy = othersTotal - total;
  const isOver = total > 0 && overBy > 0.004;

  function add(personId: string) {
    onChange([...value, { personId, amount: "" }]);
    setQuery("");
  }

  function remove(personId: string) {
    onChange(value.filter((v) => v.personId !== personId));
  }

  function setAmount(personId: string, amount: string) {
    onChange(
      value.map((v) => (v.personId === personId ? { ...v, amount } : v)),
    );
  }

  function splitEqually() {
    if (value.length === 0 || total <= 0) return;
    const heads = value.length + 1; // you + tagged people
    const each = Math.floor((total / heads) * 100) / 100;
    onChange(value.map((v) => ({ ...v, amount: each.toFixed(2) })));
  }

  const showList = focused && (suggestions.length > 0 || trimmed.length > 0);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor="tx-people">
          With people{" "}
          <span className="font-normal text-muted-foreground">(optional)</span>
        </Label>
        {value.length > 0 ? (
          <button
            type="button"
            onClick={splitEqually}
            disabled={total <= 0}
            className="press inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium text-primary hover:bg-primary/10 disabled:opacity-50"
          >
            <Divide className="size-3.5" aria-hidden="true" />
            Split equally
          </button>
        ) : null}
      </div>

      {value.length > 0 ? (
        <ul className="flex flex-col gap-1.5">
          {value.map((share) => {
            const person = byId.get(share.personId);
            const name = person?.name ?? "Unknown";
            return (
              <li
                key={share.personId}
                className="flex items-center gap-2 rounded-xl border border-border bg-card py-1.5 pr-1.5 pl-2"
              >
                <PersonAvatar name={name} seed={share.personId} size="sm" />
                <span className="min-w-0 flex-1 truncate text-sm font-medium">
                  {name}
                </span>
                <div className="flex items-center gap-1 rounded-lg border border-input bg-background px-2 focus-within:ring-3 focus-within:ring-ring/50">
                  <span className="text-xs text-muted-foreground" aria-hidden="true">
                    ₹
                  </span>
                  <input
                    inputMode="decimal"
                    placeholder="0"
                    aria-label={`${name}'s share`}
                    value={share.amount}
                    onChange={(e) =>
                      setAmount(
                        share.personId,
                        e.target.value.replace(/[^\d.]/g, ""),
                      )
                    }
                    className="h-8 w-20 bg-transparent text-right text-sm font-medium tabular-nums outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => remove(share.personId)}
                  aria-label={`Remove ${name}`}
                  className="press flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}

      <div className="relative">
        <div className="flex items-center gap-2 rounded-xl border border-input bg-card px-3 focus-within:ring-3 focus-within:ring-ring/50">
          <Search className="size-4 text-muted-foreground" aria-hidden="true" />
          <input
            id="tx-people"
            value={query}
            autoComplete="off"
            placeholder={value.length ? "Tag someone else…" : "Tag a person…"}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={() => setFocused(true)}
            onBlur={() => setTimeout(() => setFocused(false), 120)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                if (suggestions[0]) {
                  e.preventDefault();
                  add(suggestions[0].id);
                } else if (trimmed) {
                  e.preventDefault();
                  setCreating(trimmed);
                }
              }
              if (e.key === "Escape") setQuery("");
            }}
            className="h-10 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
        </div>

        {showList ? (
          <ul
            role="listbox"
            className="absolute inset-x-0 top-full z-20 mt-1 flex max-h-64 flex-col overflow-y-auto rounded-xl border border-border bg-popover p-1 inset-shadow-edge shadow-lg dark:shadow-black/40"
          >
            {suggestions.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected="false"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => add(p.id)}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-muted"
                >
                  <PersonAvatar name={p.name} seed={p.id} size="xs" />
                  <span className="flex-1 truncate">{p.name}</span>
                  {p.email ? (
                    <span className="truncate text-xs text-muted-foreground">
                      {p.email}
                    </span>
                  ) : null}
                </button>
              </li>
            ))}
            {trimmed && !exactMatch ? (
              <li>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setCreating(trimmed)}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm font-medium text-primary hover:bg-primary/10"
                >
                  <UserPlus className="size-4" aria-hidden="true" />
                  Add &ldquo;{trimmed}&rdquo; as a new person
                </button>
              </li>
            ) : null}
          </ul>
        ) : null}
      </div>

      {value.length === 0 && people.filter((p) => !p.archived).length === 0 ? (
        <button
          type="button"
          onClick={() => setCreating("")}
          className="press inline-flex w-fit items-center gap-1 text-xs font-medium text-primary hover:underline"
        >
          <Plus className="size-3.5" aria-hidden="true" />
          Add your first person
        </button>
      ) : null}

      {value.length > 0 ? (
        <p
          className={cn(
            "text-xs tabular-nums",
            isOver ? "text-destructive" : "text-muted-foreground",
          )}
          role={isOver ? "alert" : undefined}
        >
          {isOver
            ? `Shares are ${formatINR(overBy)} more than the total.`
            : `Your share ${formatINR(yourShare)} · Others ${formatINR(othersTotal)}`}
        </p>
      ) : null}

      <Dialog
        open={creating !== null}
        onOpenChange={(open) => !open && setCreating(null)}
      >
        <DialogContent open={creating !== null} className="sm:max-w-md">
          {creating !== null ? (
            <PersonForm
              person={null}
              defaultName={creating}
              onSaved={(person) => {
                upsertPersonLocal(person);
                onChange([...value, { personId: person.id, amount: "" }]);
                setQuery("");
                setCreating(null);
              }}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
