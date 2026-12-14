"use client";

import { useState, type FormEvent } from "react";
import { Loader2, Lock } from "lucide-react";
import { toast } from "sonner";
import { savePersonAction } from "@/lib/actions/people";
import type { PersonRecord } from "@/lib/types/finance";
import { savePersonSchema } from "@/lib/validation/people";
import { Button } from "@/components/ui/button";
import {
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** Add/edit a person (contact). Used in the People screen and the share picker. */
export function PersonForm({
  person,
  defaultName = "",
  onSaved,
}: {
  person: PersonRecord | null;
  defaultName?: string;
  onSaved: (person: PersonRecord) => void;
}) {
  const [syncedPerson, setSyncedPerson] = useState<PersonRecord | null>(null);
  const currentPerson = syncedPerson ?? person;
  const isEmailLocked = Boolean(currentPerson?.linked_user_id);

  const [name, setName] = useState(currentPerson?.name ?? defaultName);
  const [email, setEmail] = useState(currentPerson?.email ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    e.stopPropagation();
    setError(null);

    const submittedEmail = isEmailLocked ? (currentPerson?.email ?? "") : email;
    const parsed = savePersonSchema.safeParse({
      id: currentPerson?.id,
      name,
      email: submittedEmail,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the details.");
      return;
    }

    setPending(true);
    try {
      const res = await savePersonAction(parsed.data);
      if (!res.ok || !res.person) {
        if (res.person?.linked_user_id) {
          setSyncedPerson(res.person);
          setEmail(res.person.email ?? "");
        }
        setError(res.error ?? "Could not save person.");
        return;
      }
      const linkedNow =
        Boolean(res.person.linked_user_id) && !currentPerson?.linked_user_id;
      toast.success(
        currentPerson
          ? `${res.person.name} updated`
          : `${res.person.name} added`,
        linkedNow
          ? {
              description: `${res.person.name} is on Paisa — you've been added to their people too.`,
            }
          : undefined,
      );
      onSaved(res.person);
    } catch {
      setError("Something went wrong while saving.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle className="font-heading">
          {currentPerson ? "Edit person" : "Add person"}
        </DialogTitle>
        <DialogDescription>
          {isEmailLocked
            ? "This person is verified on Paisa. You can update their name here, while their email stays locked."
            : "Saved as a contact you can tag on expenses. If they sign up with this email, they'll see the expenses you tag them on."}
        </DialogDescription>
      </DialogHeader>

      <div className="flex flex-col gap-2">
        <Label htmlFor="person-name">Name</Label>
        <Input
          id="person-name"
          autoFocus
          value={name}
          maxLength={60}
          onChange={(e) => setName(e.target.value)}
          placeholder="Aarav Sharma"
          className="h-10"
        />
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor="person-email">
            Email{" "}
            {!isEmailLocked ? (
              <span className="text-muted-foreground">(optional)</span>
            ) : null}
          </Label>
          {isEmailLocked ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
              <Lock className="size-3" aria-hidden="true" />
              Verified
            </span>
          ) : null}
        </div>
        <Input
          id="person-email"
          type="email"
          inputMode="email"
          autoComplete="off"
          value={email}
          maxLength={254}
          disabled={isEmailLocked}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="aarav@example.com"
          className="h-10"
        />
        {isEmailLocked ? (
          <p className="text-xs text-muted-foreground">
            Email cannot be changed once this person is verified on Paisa.
          </p>
        ) : null}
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
          {currentPerson ? "Save changes" : "Add person"}
        </Button>
      </div>
    </form>
  );
}
