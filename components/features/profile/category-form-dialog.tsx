"use client";

import { useState, type FormEvent } from "react";
import { Check, Plus, Trash2 } from "lucide-react";
import { getCategoryIcon } from "@/lib/format/icons";
import type { CategoryKind, CategoryRecord } from "@/lib/types/finance";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Segmented } from "@/components/ui/fields";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  CategoryColorPicker,
  CategoryIconGrid,
  resolveCssColorToHex,
} from "./category-icon-picker";

const INITIAL_CREATE_COLOR = "#0E6B53";

export interface CategoryFormPayload {
  id?: string;
  name: string;
  kind: CategoryKind;
  color: string;
  icon: string;
}

export function CategoryFormDialog({
  open,
  mode,
  category,
  usageCount = 0,
  onOpenChange,
  onSubmit,
  onRequestDelete,
}: {
  open: boolean;
  mode: "create" | "edit";
  category?: CategoryRecord | null;
  usageCount?: number;
  onOpenChange: (open: boolean) => void;
  onSubmit: (payload: CategoryFormPayload) => Promise<boolean>;
  onRequestDelete?: (category: CategoryRecord) => void;
}) {
  const formKey =
    mode === "edit" && category ? `edit-${category.id}` : "create-category";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        open={open}
        closeLabel={mode === "edit" ? "Close edit category" : "Close new category"}
        className="top-4 max-h-[calc(100dvh-2rem)] max-w-lg translate-y-0 overflow-y-auto p-5 sm:top-1/2 sm:-translate-y-1/2 sm:p-6"
      >
        {open ? (
          <CategoryFormBody
            key={formKey}
            mode={mode}
            category={category ?? null}
            usageCount={usageCount}
            onCancel={() => onOpenChange(false)}
            onSubmit={onSubmit}
            onRequestDelete={onRequestDelete}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function CategoryFormBody({
  mode,
  category,
  usageCount,
  onCancel,
  onSubmit,
  onRequestDelete,
}: {
  mode: "create" | "edit";
  category: CategoryRecord | null;
  usageCount: number;
  onCancel: () => void;
  onSubmit: (payload: CategoryFormPayload) => Promise<boolean>;
  onRequestDelete?: (category: CategoryRecord) => void;
}) {
  const isEdit = mode === "edit" && category !== null;
  const [name, setName] = useState(category?.name ?? "");
  const [kind, setKind] = useState<CategoryKind>(category?.kind ?? "expense");
  const [color, setColor] = useState<string>(() =>
    category ? resolveCssColorToHex(category.color) : INITIAL_CREATE_COLOR,
  );
  const [icon, setIcon] = useState<string>(category?.icon || "tag");
  const [saving, setSaving] = useState(false);

  const PreviewIcon = getCategoryIcon(icon);
  const canDelete = isEdit && usageCount === 0;
  const isKindLocked = isEdit && usageCount > 0;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const clean = name.trim();
    if (!clean) return;

    setSaving(true);
    try {
      const ok = await onSubmit({
        id: category?.id,
        name: clean,
        kind,
        color,
        icon,
      });
      if (ok) {
        onCancel();
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle className="font-heading text-xl font-semibold">
          {isEdit ? "Edit category" : "New category"}
        </DialogTitle>
        <DialogDescription>
          {isEdit
            ? "Update the name, color, or icon for this category."
            : "Choose a name, type, custom color, and icon."}
        </DialogDescription>
      </DialogHeader>

      {/* Live Preview */}
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-muted/35 px-3.5 py-2.5">
        <span className="text-xs font-medium text-muted-foreground">
          Preview
        </span>
        <span
          className="inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium text-foreground"
          style={{
            background: `color-mix(in oklch, ${color} 18%, transparent)`,
          }}
        >
          <PreviewIcon
            className="size-3.5 shrink-0"
            style={{ color }}
            aria-hidden="true"
          />
          <span>{name.trim() || "Category name"}</span>
        </span>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="cat-dialog-name">Name</Label>
          <Input
            id="cat-dialog-name"
            autoFocus
            value={name}
            maxLength={30}
            onChange={(e) => setName(e.target.value)}
            placeholder="Pets, Gifts, Subscriptions…"
            className="h-10"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label>Type</Label>
          {isKindLocked ? (
            <div className="flex h-10 items-center justify-between rounded-xl border border-border bg-muted/40 px-3 text-sm text-muted-foreground">
              <span className="capitalize">{kind}</span>
              <span className="text-xs">
                {usageCount} linked {usageCount === 1 ? "item" : "items"}
              </span>
            </div>
          ) : (
            <Segmented<CategoryKind>
              label="Category type"
              value={kind}
              onChange={setKind}
              options={[
                { value: "expense", label: "Expense" },
                { value: "income", label: "Income" },
              ]}
            />
          )}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label>Color</Label>
        <CategoryColorPicker value={color} onChange={setColor} />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label>Icon</Label>
        <CategoryIconGrid value={icon} accentColor={color} onSelect={setIcon} />
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
        <div>
          {isEdit && category && onRequestDelete ? (
            <Button
              type="button"
              variant="destructive"
              disabled={!canDelete || saving}
              title={
                canDelete
                  ? `Delete ${category.name}`
                  : `Cannot delete: ${usageCount} linked ${usageCount === 1 ? "item" : "items"}`
              }
              onClick={() => {
                onCancel();
                onRequestDelete(category);
              }}
            >
              <Trash2 className="size-4" aria-hidden="true" />
              Delete
            </Button>
          ) : null}
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            disabled={saving}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={!name.trim() || saving}
            isLoading={saving}
          >
            {!saving ? (
              isEdit ? (
                <Check className="size-4" aria-hidden="true" />
              ) : (
                <Plus className="size-4" aria-hidden="true" />
              )
            ) : null}
            {isEdit ? "Save changes" : "Create category"}
          </Button>
        </div>
      </div>
    </form>
  );
}
