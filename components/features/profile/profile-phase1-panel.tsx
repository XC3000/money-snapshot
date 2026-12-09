"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useTheme } from "next-themes";
import { useRouter } from "next/navigation";
import {
  Download,
  History,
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
  updateCategoryAction,
  updateProfileNameAction,
} from "@/lib/actions/profile";
import { getCategoryIcon, resolveCategoryColor } from "@/lib/format/icons";
import {
  resolveDefaultSplitBucket,
  SPLIT_BUCKET_META,
  SPLIT_BUCKET_ORDER,
} from "@/lib/analytics/budget-split";
import { createClient } from "@/lib/supabase/client";
import type { CategoryRecord } from "@/lib/types/finance";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Panel } from "@/components/ui/fields";
import { AppLockPanel } from "@/components/features/profile/app-lock-panel";
import { clearAppLockOnSignOutAction } from "@/lib/actions/app-lock";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/page-header";
import { applyThemeWithTransition } from "@/components/ui/theme-toggle";
import { useQuickAdd } from "@/components/features/transactions/quick-add-provider";
import { useBudgetSplit } from "@/components/features/budget-split/budget-split-provider";
import {
  CategoryFormDialog,
  type CategoryFormPayload,
} from "./category-form-dialog";

interface ProfilePhase1PanelProps {
  email: string;
  displayName?: string | null;
  initialCategories?: CategoryRecord[];
  categoryUsage?: Record<string, number>;
}

export function ProfilePhase1Panel({
  email,
  displayName,
  initialCategories = [],
  categoryUsage = {},
}: ProfilePhase1PanelProps) {
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const { addCategoryLocal, updateCategoryLocal, removeCategoryLocal } =
    useQuickAdd();
  const { getCategoryBucket, setCategoryBucket } = useBudgetSplit();

  const [mounted, setMounted] = useState(false);
  const [savedName, setSavedName] = useState(displayName ?? "");
  const [nameInput, setNameInput] = useState(displayName ?? "");
  const [savingName, setSavingName] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const [categories, setCategories] =
    useState<CategoryRecord[]>(initialCategories);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingCategory, setEditingCategory] =
    useState<CategoryRecord | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteCat, setConfirmDeleteCat] =
    useState<CategoryRecord | null>(null);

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
  const isNameDirty =
    trimmedName.length > 0 && trimmedName !== savedName.trim();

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
      await clearAppLockOnSignOutAction().catch(() => {});
      toast.success("Signed out");
      router.push("/login");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  async function handleCreateCategory(
    payload: CategoryFormPayload,
  ): Promise<boolean> {
    const res = await createCategoryAction({
      name: payload.name,
      kind: payload.kind,
      color: payload.color,
      icon: payload.icon,
    });
    if (!res.ok || !res.category) {
      toast.error(res.error ?? "Could not create category.");
      return false;
    }
    const created = res.category;
    setCategories((prev) => [...prev, created]);
    addCategoryLocal(created);
    toast.success(`Added "${created.name}"`);
    return true;
  }

  async function handleUpdateCategory(
    payload: CategoryFormPayload,
  ): Promise<boolean> {
    if (!payload.id) return false;
    const res = await updateCategoryAction({
      id: payload.id,
      name: payload.name,
      kind: payload.kind,
      color: payload.color,
      icon: payload.icon,
    });
    if (!res.ok || !res.category) {
      toast.error(res.error ?? "Could not update category.");
      return false;
    }
    const saved = res.category;
    setCategories((prev) => prev.map((c) => (c.id === saved.id ? saved : c)));
    updateCategoryLocal(saved);
    toast.success(`Updated "${saved.name}"`);
    return true;
  }

  function handleRequestDeleteCategory(category: CategoryRecord) {
    if ((categoryUsage[category.id] ?? 0) > 0) {
      return;
    }
    setConfirmDeleteCat(category);
  }

  async function handleConfirmDeleteCategory() {
    const category = confirmDeleteCat;
    if (!category) return;

    setDeletingId(category.id);
    try {
      const res = await deleteCategoryAction(category.id);
      if (!res.ok) {
        toast.error(res.error ?? "Could not delete category.");
        return;
      }
      setCategories((prev) => prev.filter((c) => c.id !== category.id));
      removeCategoryLocal(category.id);
      setConfirmDeleteCat(null);
      toast.success(`Removed "${category.name}"`);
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
              <Link
                href="/activity"
                prefetch={true}
                className="press inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-medium text-foreground hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                <History className="size-4 text-muted-foreground" aria-hidden="true" />
                Audit log
              </Link>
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

      <AppLockPanel />

      {/* Categories management */}
      <Panel
        title={
          <span className="flex flex-col gap-0.5">
            <span>Categories</span>
            <span className="font-sans text-xs font-normal text-muted-foreground">
              Click any category to edit its name, color, or icon
            </span>
          </span>
        }
        className="rounded-3xl"
        action={
          <Button
            type="button"
            size="sm"
            onClick={() => setIsCreateOpen(true)}
          >
            <Plus className="size-4" aria-hidden="true" />
            New category
          </Button>
        }
      >
        <div className="grid gap-6 pt-1 md:grid-cols-2">
          <CategoryPillGroup
            title="Expense"
            categories={expenseCategories}
            categoryUsage={categoryUsage}
            deletingId={deletingId}
            onEdit={setEditingCategory}
            onRequestDelete={handleRequestDeleteCategory}
          />
          <CategoryPillGroup
            title="Income"
            categories={incomeCategories}
            categoryUsage={categoryUsage}
            deletingId={deletingId}
            onEdit={setEditingCategory}
            onRequestDelete={handleRequestDeleteCategory}
          />
        </div>

        {expenseCategories.length > 0 ? (
          <div className="mt-4 flex flex-col gap-3 border-t border-border pt-4">
            <div className="flex flex-col gap-0.5">
              <h3 className="text-xs font-medium text-muted-foreground">
                50/30/20 split buckets (expense categories)
              </h3>
              <p className="text-xs text-muted-foreground">
                Assign each expense category to Needs, Wants, or Savings to
                update your 50/30/20 bars and monthly totals in real time.
              </p>
            </div>
            <ul className="grid gap-2.5 md:grid-cols-2">
              {expenseCategories.map((cat, idx) => {
                const currentBucket = getCategoryBucket(cat);
                const { fellBackToWants } = resolveDefaultSplitBucket(cat);
                const dotColor = resolveCategoryColor(cat.color, cat.icon, idx);
                const Icon = getCategoryIcon(cat.icon);

                return (
                  <li
                    key={cat.id}
                    className="flex flex-col gap-2 rounded-2xl border border-border bg-muted/25 p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-2 text-xs font-medium text-foreground">
                        <span
                          className="flex size-6 shrink-0 items-center justify-center rounded-lg"
                          style={{
                            background: `color-mix(in oklch, ${dotColor} 18%, transparent)`,
                            color: dotColor,
                          }}
                          aria-hidden="true"
                        >
                          <Icon className="size-3.5" />
                        </span>
                        <span className="truncate">{cat.name}</span>
                      </span>
                      {fellBackToWants ? (
                        <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground">
                          Defaulted to Wants
                        </span>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {SPLIT_BUCKET_ORDER.map((bucket) => {
                        const meta = SPLIT_BUCKET_META[bucket];
                        const isSelected = currentBucket === bucket;
                        return (
                          <Chip
                            key={bucket}
                            selected={isSelected}
                            onClick={() => setCategoryBucket(cat.id, bucket)}
                            className="px-2.5 py-1 text-[11px]"
                          >
                            <span
                              className="size-1.5 rounded-full"
                              style={{ background: meta.cssVar }}
                              aria-hidden="true"
                            />
                            {meta.label}
                          </Chip>
                        );
                      })}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}
      </Panel>

      {/* Create category modal */}
      <CategoryFormDialog
        open={isCreateOpen}
        mode="create"
        onOpenChange={setIsCreateOpen}
        onSubmit={handleCreateCategory}
      />

      {/* Edit category modal */}
      <CategoryFormDialog
        open={Boolean(editingCategory)}
        mode="edit"
        category={editingCategory}
        usageCount={editingCategory ? (categoryUsage[editingCategory.id] ?? 0) : 0}
        onOpenChange={(open) => {
          if (!open) setEditingCategory(null);
        }}
        onSubmit={handleUpdateCategory}
        onRequestDelete={handleRequestDeleteCategory}
      />

      {/* Delete confirmation modal */}
      <Dialog
        open={Boolean(confirmDeleteCat)}
        onOpenChange={(open) => {
          if (!open && !deletingId) setConfirmDeleteCat(null);
        }}
      >
        <DialogContent
          open={Boolean(confirmDeleteCat)}
          closeLabel="Cancel category deletion"
          className="max-w-sm"
        >
          {confirmDeleteCat ? (
            <ConfirmDeleteCategoryBody
              category={confirmDeleteCat}
              isDeleting={deletingId === confirmDeleteCat.id}
              onCancel={() => setConfirmDeleteCat(null)}
              onConfirm={handleConfirmDeleteCategory}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ConfirmDeleteCategoryBody({
  category,
  isDeleting,
  onCancel,
  onConfirm,
}: {
  category: CategoryRecord;
  isDeleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const dotColor = resolveCategoryColor(category.color, category.icon);
  const Icon = getCategoryIcon(category.icon);

  return (
    <div className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle className="font-heading text-lg font-semibold">
          Delete category?
        </DialogTitle>
        <DialogDescription>
          This removes the category from your {category.kind} list. This action
          cannot be undone.
        </DialogDescription>
      </DialogHeader>

      <div className="flex items-center gap-2.5 rounded-2xl border border-border bg-muted/40 px-3.5 py-2.5 text-sm font-medium">
        <span
          className="flex size-7 shrink-0 items-center justify-center rounded-lg"
          style={{
            background: `color-mix(in oklch, ${dotColor} 20%, transparent)`,
            color: dotColor,
          }}
          aria-hidden="true"
        >
          <Icon className="size-4" />
        </span>
        <span className="truncate">{category.name}</span>
      </div>

      <div className="flex items-center justify-end gap-2 pt-1">
        <Button
          type="button"
          variant="outline"
          disabled={isDeleting}
          onClick={onCancel}
        >
          Cancel
        </Button>
        <Button
          type="button"
          variant="destructive"
          isLoading={isDeleting}
          onClick={onConfirm}
        >
          Delete category
        </Button>
      </div>
    </div>
  );
}

function CategoryPillGroup({
  title,
  categories,
  categoryUsage,
  deletingId,
  onEdit,
  onRequestDelete,
}: {
  title: string;
  categories: CategoryRecord[];
  categoryUsage: Record<string, number>;
  deletingId: string | null;
  onEdit: (cat: CategoryRecord) => void;
  onRequestDelete: (cat: CategoryRecord) => void;
}) {
  return (
    <div className="flex flex-col gap-2.5">
      <h3 className="text-xs font-medium text-muted-foreground">{title}</h3>
      {categories.length === 0 ? (
        <p className="text-xs text-muted-foreground">No categories yet.</p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {categories.map((cat, idx) => {
            const usageCount = categoryUsage[cat.id] ?? 0;
            const isDeleting = deletingId === cat.id;
            const dotColor = resolveCategoryColor(cat.color, cat.icon, idx);
            const Icon = getCategoryIcon(cat.icon);

            return (
              <li
                key={cat.id}
                className="inline-flex items-center gap-1 rounded-full py-1 pr-1.5 pl-1.5 text-xs font-medium text-foreground"
                style={{
                  background: `color-mix(in oklch, ${dotColor} 18%, transparent)`,
                }}
              >
                <button
                  type="button"
                  onClick={() => onEdit(cat)}
                  aria-label={`Edit ${cat.name}`}
                  className="press inline-flex items-center gap-1.5 rounded-full px-1.5 py-0.5 hover:bg-background/40 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  <Icon
                    className="size-3.5 shrink-0"
                    style={{ color: dotColor }}
                    aria-hidden="true"
                  />
                  <span>{cat.name}</span>
                </button>

                <button
                  type="button"
                  disabled={usageCount > 0 || isDeleting}
                  onClick={() => onRequestDelete(cat)}
                  title={
                    usageCount > 0
                      ? `Cannot delete: ${usageCount} linked ${usageCount === 1 ? "item" : "items"}`
                      : `Delete ${cat.name}`
                  }
                  aria-label={
                    usageCount > 0
                      ? `Cannot delete ${cat.name} (${usageCount} linked ${usageCount === 1 ? "item" : "items"})`
                      : `Delete ${cat.name}`
                  }
                  className="press flex size-5 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-destructive/15 hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent disabled:hover:text-muted-foreground"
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
