"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useTheme } from "next-themes";
import { useRouter } from "next/navigation";
import {
  Download,
  Loader2,
  LogOut,
  Monitor,
  Moon,
  Plus,
  Sun,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  createCategoryAction,
  deleteCategoryAction,
  exportTransactionsCsvAction,
  updateProfileNameAction,
} from "@/lib/actions/profile";
import { CATEGORY_PALETTE, resolveCategoryColor } from "@/lib/format/icons";
import { createClient } from "@/lib/supabase/client";
import type { CategoryKind, CategoryRecord } from "@/lib/types/finance";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Panel, Segmented } from "@/components/ui/fields";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/page-header";
import { applyThemeWithTransition } from "@/components/ui/theme-toggle";
import { useQuickAdd } from "@/components/features/transactions/quick-add-provider";

interface ProfilePhase1PanelProps {
  email: string;
  displayName?: string | null;
  initialCategories?: CategoryRecord[];
}

export function ProfilePhase1Panel({
  email,
  displayName,
  initialCategories = [],
}: ProfilePhase1PanelProps) {
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const { addCategoryLocal, removeCategoryLocal } = useQuickAdd();

  const [mounted, setMounted] = useState(false);
  const [savedName, setSavedName] = useState(displayName ?? "");
  const [nameInput, setNameInput] = useState(displayName ?? "");
  const [savingName, setSavingName] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const [categories, setCategories] =
    useState<CategoryRecord[]>(initialCategories);
  const [catName, setCatName] = useState("");
  const [catKind, setCatKind] = useState<CategoryKind>("expense");
  const [catColor, setCatColor] = useState<string>(CATEGORY_PALETTE[0]);
  const [addingCategory, setAddingCategory] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setSavedName(displayName ?? "");
    setNameInput(displayName ?? "");
  }, [displayName]);

  useEffect(() => {
    setCategories(initialCategories);
  }, [initialCategories]);

  const trimmedName = nameInput.trim();
  const isNameDirty = trimmedName.length > 0 && trimmedName !== savedName.trim();

  const expenseCategories = useMemo(
    () => categories.filter((c) => c.kind === "expense"),
    [categories],
  );
  const incomeCategories = useMemo(
    () => categories.filter((c) => c.kind === "income"),
    [categories],
  );

  async function handleSaveName(e: FormEvent) {
    e.preventDefault();
    if (!isNameDirty) return;

    setSavingName(true);
    try {
      const res = await updateProfileNameAction({ displayName: trimmedName });
      if (!res.ok || !res.displayName) {
        toast.error(res.error ?? "Could not update name.");
        return;
      }
      setSavedName(res.displayName);
      setNameInput(res.displayName);
      toast.success("Name updated");
      router.refresh();
    } finally {
      setSavingName(false);
    }
  }

  async function handleExportCsv() {
    setExportingCsv(true);
    try {
      const res = await exportTransactionsCsvAction();
      if (!res.ok || !res.csv || !res.filename) {
        toast.error(res.error ?? "Could not export transactions.");
        return;
      }
      const blob = new Blob([res.csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = res.filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast.success(
        `Exported ${res.count ?? 0} ${res.count === 1 ? "transaction" : "transactions"}`,
      );
    } finally {
      setExportingCsv(false);
    }
  }

  async function handleSignOut() {
    setSigningOut(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signOut();
      if (error) {
        toast.error(error.message);
        return;
      }
      toast.success("Signed out");
      router.push("/login");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  async function handleAddCategory(e: FormEvent) {
    e.preventDefault();
    const clean = catName.trim();
    if (!clean) return;

    setAddingCategory(true);
    try {
      const res = await createCategoryAction({
        name: clean,
        kind: catKind,
        color: catColor as (typeof CATEGORY_PALETTE)[number],
      });
      if (!res.ok || !res.category) {
        toast.error(res.error ?? "Could not create category.");
        return;
      }
      const created = res.category;
      setCategories((prev) => [...prev, created]);
      addCategoryLocal(created);
      setCatName("");
      toast.success(`Added "${created.name}"`);
      router.refresh();
    } finally {
      setAddingCategory(false);
    }
  }

  async function handleDeleteCategory(category: CategoryRecord) {
    setDeletingId(category.id);
    const previous = categories;
    setCategories((prev) => prev.filter((c) => c.id !== category.id));
    removeCategoryLocal(category.id);

    try {
      const res = await deleteCategoryAction(category.id);
      if (!res.ok) {
        setCategories(previous);
        addCategoryLocal(category);
        toast.error(res.error ?? "Could not delete category.");
        return;
      }
      toast.success(`Removed "${category.name}"`);
      router.refresh();
    } finally {
      setDeletingId(null);
    }
  }

  const themeOptions = [
    { value: "system", label: "System", icon: Monitor },
    { value: "light", label: "Light", icon: Sun },
    { value: "dark", label: "Dark", icon: Moon },
  ] as const;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Profile"
        title={savedName || email.split("@")[0] || "Your Profile"}
      />

      <div className="stagger grid gap-4 lg:grid-cols-2">
        <Panel title="Your details" className="rounded-3xl">
          <form onSubmit={handleSaveName} className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="p-name">Name</Label>
              <Input
                id="p-name"
                value={nameInput}
                maxLength={60}
                placeholder="Your name"
                onChange={(e) => setNameInput(e.target.value)}
                className="h-10"
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="p-email">Email</Label>
              <Input
                id="p-email"
                value={email}
                readOnly
                disabled
                className="h-10"
              />
            </div>
            <div>
              <Button
                type="submit"
                disabled={!isNameDirty || savingName}
                isLoading={savingName}
              >
                Save name
              </Button>
            </div>
          </form>
        </Panel>

        <Panel title="Appearance" className="rounded-3xl">
          <p className="-mt-2 text-sm text-muted-foreground">
            Choose how Paisa looks on this device.
          </p>
          <div
            role="radiogroup"
            aria-label="Color theme"
            className="flex gap-1 rounded-xl bg-muted p-1"
          >
            {themeOptions.map((opt) => {
              const Icon = opt.icon;
              const active = mounted && theme === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={(e) =>
                    applyThemeWithTransition(opt.value, {
                      x: e.clientX,
                      y: e.clientY,
                    })(setTheme)
                  }
                  className={cn(
                    "press flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                    active && "bg-card text-foreground shadow-sm",
                  )}
                >
                  <Icon className="size-4" aria-hidden="true" />
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="mt-2 flex flex-col gap-3 border-t border-border pt-4">
            <span className="text-sm font-medium">Your data</span>
            <div className="flex flex-wrap items-center gap-2.5">
              <Button
                type="button"
                variant="outline"
                isLoading={exportingCsv}
                onClick={handleExportCsv}
              >
                <Download className="size-4" aria-hidden="true" />
                Export transactions (CSV)
              </Button>
              <Button
                type="button"
                variant="destructive"
                isLoading={signingOut}
                onClick={handleSignOut}
              >
                <LogOut className="size-4" aria-hidden="true" />
                Sign out
              </Button>
            </div>
          </div>
        </Panel>
      </div>

      {/* Categories management */}
      <Panel title="Categories" className="rounded-3xl">
        <form
          onSubmit={handleAddCategory}
          className="flex flex-col gap-3 rounded-2xl bg-muted/55 p-3.5"
        >
          <Label htmlFor="new-category-name" className="text-xs font-medium">
            New category
          </Label>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <Input
              id="new-category-name"
              value={catName}
              maxLength={30}
              onChange={(e) => setCatName(e.target.value)}
              placeholder="Pets, Gifts, Subscriptions…"
              className="h-10 flex-1 bg-card"
            />

            <Segmented<CategoryKind>
              label="Category type"
              value={catKind}
              onChange={setCatKind}
              className="lg:w-44"
              options={[
                { value: "expense", label: "Expense" },
                { value: "income", label: "Income" },
              ]}
            />

            <div
              role="radiogroup"
              aria-label="Category color"
              className="flex flex-wrap items-center gap-1.5"
            >
              {CATEGORY_PALETTE.map((swatch, idx) => {
                const selected = catColor === swatch;
                return (
                  <button
                    key={swatch}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    aria-label={`Color ${idx + 1}`}
                    onClick={() => setCatColor(swatch)}
                    className={cn(
                      "press size-6 rounded-full transition-transform focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                      selected &&
                        "ring-2 ring-foreground ring-offset-2 ring-offset-card",
                    )}
                    style={{ background: swatch }}
                  />
                );
              })}
            </div>

            <Button
              type="submit"
              disabled={!catName.trim() || addingCategory}
              isLoading={addingCategory}
              className="h-10 shrink-0 px-4"
            >
              {!addingCategory ? (
                <Plus className="size-4" aria-hidden="true" />
              ) : null}
              Add
            </Button>
          </div>
        </form>

        <div className="grid gap-6 pt-1 md:grid-cols-2">
          <CategoryPillGroup
            title="Expense"
            categories={expenseCategories}
            deletingId={deletingId}
            onDelete={handleDeleteCategory}
          />
          <CategoryPillGroup
            title="Income"
            categories={incomeCategories}
            deletingId={deletingId}
            onDelete={handleDeleteCategory}
          />
        </div>
      </Panel>
    </div>
  );
}

function CategoryPillGroup({
  title,
  categories,
  deletingId,
  onDelete,
}: {
  title: string;
  categories: CategoryRecord[];
  deletingId: string | null;
  onDelete: (cat: CategoryRecord) => void;
}) {
  return (
    <div className="flex flex-col gap-2.5">
      <h3 className="text-xs font-medium text-muted-foreground">{title}</h3>
      {categories.length === 0 ? (
        <p className="text-xs text-muted-foreground">No categories yet.</p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {categories.map((cat, idx) => {
            const dotColor = resolveCategoryColor(cat.color, cat.icon, idx);
            const isDeleting = deletingId === cat.id;

            return (
              <li
                key={cat.id}
                className="inline-flex items-center gap-2 rounded-full py-1.5 pr-2 pl-3 text-xs font-medium text-foreground"
                style={{
                  background: `color-mix(in oklch, ${dotColor} 18%, transparent)`,
                }}
              >
                <span
                  className="size-2 shrink-0 rounded-full"
                  style={{ background: dotColor }}
                  aria-hidden="true"
                />
                <span>{cat.name}</span>
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => onDelete(cat)}
                  aria-label={`Delete ${cat.name}`}
                  className="press flex size-5 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-destructive/15 hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-50"
                >
                  {isDeleting ? (
                    <Loader2 className="size-3 animate-spin" aria-hidden="true" />
                  ) : (
                    <Trash2 className="size-3" aria-hidden="true" />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
