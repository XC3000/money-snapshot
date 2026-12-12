"use client";

import { useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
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
  const [name, setName] = useState(person?.name ?? defaultName);
  const [email, setEmail] = useState(person?.email ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    e.stopPropagation();
    setError(null);

    const parsed = savePersonSchema.safeParse({ id: person?.id, name, email });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the details.");
      return;
    }

    setPending(true);
    try {
      const res = await savePersonAction(parsed.data);
      if (!res.ok || !res.person) {
        setError(res.error ?? "Could not save person.");
        return;
      }
      const linkedNow =
        Boolean(res.person.linked_user_id) && !person?.linked_user_id;
      toast.success(
        person ? `${res.person.name} updated` : `${res.person.name} added`,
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
          {person ? "Edit person" : "Add person"}
        </DialogTitle>
        <DialogDescription>
          Saved as a contact you can tag on expenses. If they sign up with this
          email, they&apos;ll see the expenses you tag them on.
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
        <Label htmlFor="person-email">
          Email <span className="text-muted-foreground">(optional)</span>
        </Label>
        <Input
          id="person-email"
          type="email"
          inputMode="email"
          autoComplete="off"
          value={email}
          maxLength={254}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="aarav@example.com"
          className="h-10"
        />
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
          {person ? "Save changes" : "Add person"}
        </Button>
      </div>
    </form>
  );
}
