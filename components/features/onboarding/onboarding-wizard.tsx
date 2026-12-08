"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Banknote,
  ChartLine,
  CreditCard,
  Landmark,
  Loader2,
  Smartphone,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { completeOnboardingAction } from "@/lib/actions/onboarding";
import { accountTypeValues } from "@/lib/validation/onboarding";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

type AccountType = (typeof accountTypeValues)[number];

const ACCOUNT_TYPE_META: Record<
  AccountType,
  { label: string; icon: LucideIcon }
> = {
  bank: { label: "Bank", icon: Landmark },
  cash: { label: "Cash", icon: Banknote },
  card: { label: "Card", icon: CreditCard },
  upi_wallet: { label: "UPI wallet", icon: Smartphone },
  investment: { label: "Investment", icon: ChartLine },
};

export function OnboardingWizard({
  initialName,
}: {
  initialName?: string | null;
}) {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2>(1);
  const [name, setName] = useState(initialName ?? "");
  const [accName, setAccName] = useState("");
  const [accType, setAccType] = useState<AccountType>("bank");
  const [opening, setOpening] = useState("");
  const [pending, setPending] = useState(false);

  const nextStep = (e: FormEvent) => {
    e.preventDefault();
    setStep(2);
  };

  async function finish(e: FormEvent) {
    e.preventDefault();
    const displayName = name.trim() || "Friend";
    const accounts = accName.trim()
      ? [
          {
            name: accName.trim().slice(0, 40),
            type: accType,
            openingBalance: Number(opening) || 0,
          },
        ]
      : [];

    setPending(true);
    try {
      const result = await completeOnboardingAction({
        displayName: displayName.slice(0, 60),
        accounts,
      });
      if (!result.ok) {
        toast.error(result.error ?? "Unable to save setup.");
        return;
      }
      toast.success("Your snapshot is ready");
      router.push("/dashboard");
      router.refresh();
    } catch {
      toast.error("Something went wrong while saving.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mx-auto flex max-w-md flex-col gap-8 py-4">
      <div className="flex items-center justify-between">
        <div
          className="flex items-center gap-2"
          aria-label={`Step ${step} of 2`}
        >
          {[1, 2].map((s) => (
            <span
              key={s}
              className={cn(
                "h-1.5 rounded-full transition-all duration-500",
                s <= step ? "w-10 bg-primary" : "w-6 bg-muted",
              )}
            />
          ))}
        </div>
        <Link
          href="/dashboard"
          className="text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          Skip for now
        </Link>
      </div>

      {step === 1 ? (
        <form key="s1" onSubmit={nextStep} className="stagger flex flex-col gap-6">
          <div className="flex flex-col gap-2">
            <p className="text-sm font-medium text-primary">Step 1 of 2</p>
            <h1 className="font-heading text-3xl font-semibold tracking-tight text-balance">
              What should we call you?
            </h1>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="ob-name">Your name</Label>
            <Input
              id="ob-name"
              autoFocus
              value={name}
              maxLength={60}
              onChange={(e) => setName(e.target.value)}
              placeholder="Aarav, Priya..."
              className="h-11"
            />
          </div>
          <Button type="submit" size="lg" className="press h-11">
            Continue
            <ArrowRight className="size-4" aria-hidden="true" />
          </Button>
        </form>
      ) : (
        <form key="s2" onSubmit={finish} className="stagger flex flex-col gap-6">
          <div className="flex flex-col gap-2">
            <p className="text-sm font-medium text-primary">Step 2 of 2</p>
            <h1 className="font-heading text-3xl font-semibold tracking-tight text-balance">
              Add your first account
            </h1>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Where does most of your money live? You can add more later.
            </p>
          </div>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-sm font-medium">Type</legend>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
              {accountTypeValues.map((t) => {
                const Meta = ACCOUNT_TYPE_META[t];
                const on = t === accType;
                return (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setAccType(t)}
                    className={cn(
                      "press flex flex-col items-center gap-1.5 rounded-xl border border-border bg-card p-3 text-xs font-medium focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                      on &&
                        "border-primary bg-secondary text-secondary-foreground",
                    )}
                  >
                    <Meta.icon className="size-5" aria-hidden="true" />
                    {Meta.label}
                  </button>
                );
              })}
            </div>
          </fieldset>
          <div className="flex flex-col gap-2">
            <Label htmlFor="ob-acc">Account name</Label>
            <Input
              id="ob-acc"
              value={accName}
              maxLength={40}
              onChange={(e) => setAccName(e.target.value)}
              placeholder="HDFC Savings"
              className="h-11"
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="ob-open">Current balance (₹)</Label>
            <Input
              id="ob-open"
              inputMode="numeric"
              value={opening}
              onChange={(e) => setOpening(e.target.value.replace(/[^\d.]/g, ""))}
              placeholder="25000"
              className="h-11 tabular-nums"
            />
          </div>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="press h-11"
              onClick={() => setStep(1)}
              disabled={pending}
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
              Back
            </Button>
            <Button
              type="submit"
              variant="gold"
              size="lg"
              disabled={pending}
              className="press h-11 flex-1"
            >
              {pending ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : null}
              Finish setup
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
