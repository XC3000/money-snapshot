"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { completeOnboardingAction } from "@/lib/actions/onboarding";
import { accountTypeValues } from "@/lib/validation/onboarding";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type AccountType = (typeof accountTypeValues)[number];

interface DraftAccount {
  id: string;
  name: string;
  type: AccountType;
  openingBalance: string;
}

const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  bank: "Bank",
  upi_wallet: "UPI Wallet",
  cash: "Cash",
  card: "Credit Card",
  investment: "Investment",
};

interface OnboardingWizardProps {
  initialName?: string | null;
}

export function OnboardingWizard({ initialName }: OnboardingWizardProps) {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2>(1);
  const [displayName, setDisplayName] = useState(initialName ?? "");
  const [nameError, setNameError] = useState<string | null>(null);
  const [accounts, setAccounts] = useState<DraftAccount[]>([
    {
      id: "acc-1",
      name: "Primary Bank",
      type: "bank",
      openingBalance: "0",
    },
  ]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  function handleNextStep(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = displayName.trim();
    if (!trimmed) {
      setNameError("Enter your name or skip this step.");
      return;
    }
    setNameError(null);
    setStep(2);
  }

  function addDraftAccount() {
    if (accounts.length >= 5) return;
    setAccounts((prev) => [
      ...prev,
      {
        id: `acc-${Date.now()}`,
        name: "",
        type: "upi_wallet",
        openingBalance: "0",
      },
    ]);
  }

  function removeDraftAccount(id: string) {
    setAccounts((prev) => prev.filter((item) => item.id !== id));
  }

  function updateDraftAccount(
    id: string,
    patch: Partial<Omit<DraftAccount, "id">>,
  ) {
    setAccounts((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );
  }

  async function handleFinish(skipAccounts = false) {
    const trimmedName = displayName.trim() || "Friend";
    const parsedAccounts = skipAccounts
      ? []
      : accounts
          .filter((a) => a.name.trim().length > 0)
          .map((a) => ({
            name: a.name.trim(),
            type: a.type,
            openingBalance: Number.parseFloat(a.openingBalance) || 0,
          }));

    setIsSubmitting(true);
    try {
      const result = await completeOnboardingAction({
        displayName: trimmedName,
        accounts: parsedAccounts,
      });

      if (!result.ok) {
        toast.error(result.error ?? "Unable to save onboarding details.");
        return;
      }

      toast.success("Your Vault is ready.");
      router.push("/dashboard");
      router.refresh();
    } catch {
      toast.error("Something went wrong while saving.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-lg py-4">
      <div className="mb-4 flex items-center justify-between">
        <p className="vault-label">Step {step} of 2</p>
        <button
          type="button"
          onClick={() => router.push("/dashboard")}
          className="text-xs font-medium text-ink-2 underline-offset-4 hover:text-ink hover:underline"
        >
          Skip for now
        </button>
      </div>

      {step === 1 ? (
        <Card>
          <CardHeader>
            <CardTitle className="font-display text-[34px] leading-[40px]">
              What should we call you?
            </CardTitle>
            <CardDescription>
              Personalizes your snapshot greeting and profile.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleNextStep} className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="onboarding-name">Display name</Label>
                <Input
                  id="onboarding-name"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Aarav, Priya..."
                  autoFocus
                  aria-invalid={Boolean(nameError)}
                />
                {nameError ? (
                  <p className="text-xs text-out">{nameError}</p>
                ) : null}
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setStep(2)}
                >
                  Skip step
                </Button>
                <Button type="submit" variant="gold">
                  Continue
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="font-display text-[34px] leading-[40px]">
              Add your first accounts
            </CardTitle>
            <CardDescription>
              Start with opening balances so your net worth is accurate today.
            </CardDescription>
          </CardHeader>

          <CardContent className="flex flex-col gap-4">
            {accounts.map((account, index) => (
              <div
                key={account.id}
                className="flex flex-col gap-3 rounded-[var(--radius-btn)] border border-line bg-surface-2 p-4"
              >
                <div className="flex items-center justify-between">
                  <span className="vault-label">Account {index + 1}</span>
                  {accounts.length > 1 ? (
                    <button
                      type="button"
                      onClick={() => removeDraftAccount(account.id)}
                      aria-label={`Remove account ${index + 1}`}
                      className="inline-flex size-8 items-center justify-center rounded-full text-ink-2 hover:bg-surface-3 hover:text-out"
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </button>
                  ) : null}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor={`acc-name-${account.id}`}>Name</Label>
                    <Input
                      id={`acc-name-${account.id}`}
                      value={account.name}
                      onChange={(e) =>
                        updateDraftAccount(account.id, { name: e.target.value })
                      }
                      placeholder="HDFC Savings, Cash..."
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor={`acc-bal-${account.id}`}>
                      Opening balance (₹)
                    </Label>
                    <Input
                      id={`acc-bal-${account.id}`}
                      type="number"
                      inputMode="decimal"
                      step="0.01"
                      value={account.openingBalance}
                      onChange={(e) =>
                        updateDraftAccount(account.id, {
                          openingBalance: e.target.value,
                        })
                      }
                      className="num"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {accountTypeValues.map((typeOption) => (
                    <Chip
                      key={typeOption}
                      selected={account.type === typeOption}
                      onClick={() =>
                        updateDraftAccount(account.id, { type: typeOption })
                      }
                    >
                      {ACCOUNT_TYPE_LABELS[typeOption]}
                    </Chip>
                  ))}
                </div>
              </div>
            ))}

            {accounts.length < 5 ? (
              <Button
                type="button"
                variant="outline"
                onClick={addDraftAccount}
                className="w-full"
              >
                <Plus className="size-4" aria-hidden="true" />
                <span>Add another account</span>
              </Button>
            ) : null}

            <div className="flex items-center justify-between gap-3 pt-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setStep(1)}
                disabled={isSubmitting}
              >
                Back
              </Button>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={isSubmitting}
                  onClick={() => handleFinish(true)}
                >
                  Skip accounts
                </Button>
                <Button
                  type="button"
                  variant="gold"
                  isLoading={isSubmitting}
                  onClick={() => handleFinish(false)}
                >
                  Finish setup
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
