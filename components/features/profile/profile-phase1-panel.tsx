"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useTheme } from "next-themes";
import { useRouter } from "next/navigation";
import {
  Check,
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
  updateCategoryAction,
  updateProfileNameAction,
} from "@/lib/actions/profile";
import {
  CATEGORY_PALETTE,
  getCategoryIcon,
  resolveCategoryColor,
} from "@/lib/format/icons";
import { createClient } from "@/lib/supabase/client";
import type { CategoryKind, CategoryRecord } from "@/lib/types/finance";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Panel, Segmented } from "@/components/ui/fields";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/page-header";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { applyThemeWithTransition } from "@/components/ui/theme-toggle";
import { useQuickAdd } from "@/components/features/transactions/quick-add-provider";
import {
  CategoryColorSwatches,
  CategoryIconGrid,
  CategoryIconPickerPopover,
} from "./category-icon-picker";

interface ProfilePhase1PanelProps {
  email: string;
  displayName?: string | null;
  initialCategories?: CategoryRecord[];
  categoryUsage?: Record<string, number>;
}

function resolvePaletteDefault(
  color?: string | null,
  icon?: string | null,
  idx = 0,
): (typeof CATEGORY_PALETTE)[number] {
  const resolved = resolveCategoryColor(color, icon, idx);
  const match = CATEGORY_PALETTE.find((p) => p === resolved);
  return match ?? CATEGORY_PALETTE[idx % CATEGORY_PALETTE.length];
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
  const [catIcon, setCatIcon] = useState<string>("tag");
  const [addingCategory, setAddingCategory] = useState(false);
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
        icon: catIcon,
      });
      if (!res.ok || !res.category) {
        toast.error(res.error ?? "Could not create category.");
        return;
      }
      const created = res.category;
      setCategories((prev) => [...prev, created]);
      addCategoryLocal(created);
      setCatName("");
      setCatIcon("tag");
      toast.success(`Added "${created.name}"`);
      router.refresh();
    } finally {
      setAddingCategory(false);
    }
  }

  async function handleUpdateCategory(updated: {
    id: string;
    name: string;
    color: (typeof CATEGORY_PALETTE)[number];
    icon: string;
  }): Promise<boolean> {
    const res = await updateCategoryAction(updated);
    if (!res.ok || !res.category) {
      toast.error(res.error ?? "Could not update category.");
      return false;
    }
    const saved = res.category;
    setCategories((prev) => prev.map((c) => (c.id === saved.id ? saved : c)));
    updateCategoryLocal(saved);
    toast.success(`Updated "${saved.name}"`);
    router.refresh();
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
      <Panel
        title="Categories"
        className="rounded-3xl"
        action={
          <span className="text-xs text-muted-foreground">
            Click any tag to customize its icon or color
          </span>
        }
      >
        <form
          onSubmit={handleAddCategory}
          className="flex flex-col gap-3 rounded-2xl bg-muted/55 p-3.5"
        >
          <Label htmlFor="new-category-name" className="text-xs font-medium">
            New category
          </Label>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <div className="flex flex-1 items-center gap-2">
              <CategoryIconPickerPopover
                value={catIcon}
                accentColor={catColor}
                onChange={setCatIcon}
              />
              <Input
                id="new-category-name"
                value={catName}
                maxLength={30}
                onChange={(e) => setCatName(e.target.value)}
                placeholder="Pets, Gifts, Subscriptions…"
                className="h-10 flex-1 bg-card"
              />
            </div>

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

            <CategoryColorSwatches value={catColor} onChange={setCatColor} />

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
            categoryUsage={categoryUsage}
            deletingId={deletingId}
            onUpdate={handleUpdateCategory}
            onRequestDelete={handleRequestDeleteCategory}
          />
          <CategoryPillGroup
            title="Income"
            categories={incomeCategories}
            categoryUsage={categoryUsage}
            deletingId={deletingId}
            onUpdate={handleUpdateCategory}
            onRequestDelete={handleRequestDeleteCategory}
          />
        </div>
      </Panel>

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
  onUpdate,
  onRequestDelete,
}: {
  title: string;
  categories: CategoryRecord[];
  categoryUsage: Record<string, number>;
  deletingId: string | null;
  onUpdate: (input: {
    id: string;
    name: string;
    color: (typeof CATEGORY_PALETTE)[number];
    icon: string;
  }) => Promise<boolean>;
  onRequestDelete: (cat: CategoryRecord) => void;
}) {
  return (
    <div className="flex flex-col gap-2.5">
      <h3 className="text-xs font-medium text-muted-foreground">{title}</h3>
      {categories.length === 0 ? (
        <p className="text-xs text-muted-foreground">No categories yet.</p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {categories.map((cat, idx) => (
            <EditableCategoryPill
              key={cat.id}
              category={cat}
              index={idx}
              usageCount={categoryUsage[cat.id] ?? 0}
              isDeleting={deletingId === cat.id}
              onUpdate={onUpdate}
              onRequestDelete={() => onRequestDelete(cat)}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function EditableCategoryPill({
  category,
  index,
  usageCount,
  isDeleting,
  onUpdate,
  onRequestDelete,
}: {
  category: CategoryRecord;
  index: number;
  usageCount: number;
  isDeleting: boolean;
  onUpdate: (input: {
    id: string;
    name: string;
    color: (typeof CATEGORY_PALETTE)[number];
    icon: string;
  }) => Promise<boolean>;
  onRequestDelete: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [draftName, setDraftName] = useState(category.name);
  const [draftColor, setDraftColor] = useState<string>(
    resolvePaletteDefault(category.color, category.icon, index),
  );
  const [draftIcon, setDraftIcon] = useState<string>(category.icon || "tag");
  const [saving, setSaving] = useState(false);

  const dotColor = resolveCategoryColor(category.color, category.icon, index);
  const Icon = getCategoryIcon(category.icon);

  function handleOpenChange(nextOpen: boolean) {
    if (nextOpen) {
      setDraftName(category.name);
      setDraftColor(resolvePaletteDefault(category.color, category.icon, index));
      setDraftIcon(category.icon || "tag");
    }
    setOpen(nextOpen);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    const clean = draftName.trim();
    if (!clean) return;

    setSaving(true);
    try {
      const ok = await onUpdate({
        id: category.id,
        name: clean,
        color: draftColor as (typeof CATEGORY_PALETTE)[number],
        icon: draftIcon,
      });
      if (ok) {
        setOpen(false);
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <li
      className="inline-flex items-center gap-1 rounded-full py-1 pr-1.5 pl-1.5 text-xs font-medium text-foreground"
      style={{
        background: `color-mix(in oklch, ${dotColor} 18%, transparent)`,
      }}
    >
      <Popover open={open} onOpenChange={handleOpenChange}>
        <PopoverTrigger
          aria-label={`Edit ${category.name}`}
          className="press inline-flex items-center gap-1.5 rounded-full px-1.5 py-0.5 hover:bg-background/40 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <Icon
            className="size-3.5 shrink-0"
            style={{ color: dotColor }}
            aria-hidden="true"
          />
          <span>{category.name}</span>
        </PopoverTrigger>

        <PopoverContent
          align="start"
          sideOffset={6}
          className="w-76 gap-3 rounded-2xl p-3.5"
        >
          <form onSubmit={handleSave} className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <Label
                htmlFor={`edit-cat-${category.id}`}
                className="text-xs text-muted-foreground"
              >
                Category name
              </Label>
              <Input
                id={`edit-cat-${category.id}`}
                value={draftName}
                maxLength={30}
                onChange={(e) => setDraftName(e.target.value)}
                className="h-9 text-sm"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-xs text-muted-foreground">Color</span>
              <CategoryColorSwatches
                value={draftColor}
                onChange={setDraftColor}
                size="sm"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-xs text-muted-foreground">Icon</span>
              <CategoryIconGrid
                value={draftIcon}
                accentColor={draftColor}
                onSelect={setDraftIcon}
              />
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-border pt-2.5">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setOpen(false)}
                disabled={saving}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={!draftName.trim() || saving}
                isLoading={saving}
              >
                {!saving ? <Check className="size-3.5" aria-hidden="true" /> : null}
                Save
              </Button>
            </div>
          </form>
        </PopoverContent>
      </Popover>

      <button
        type="button"
        disabled={usageCount > 0 || isDeleting}
        onClick={onRequestDelete}
        title={
          usageCount > 0
            ? `Cannot delete: ${usageCount} linked ${usageCount === 1 ? "item" : "items"}`
            : `Delete ${category.name}`
        }
        aria-label={
          usageCount > 0
            ? `Cannot delete ${category.name} (${usageCount} linked ${usageCount === 1 ? "item" : "items"})`
            : `Delete ${category.name}`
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
}
