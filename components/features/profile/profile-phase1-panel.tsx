"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { LogOut } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ThemeToggle } from "@/components/ui/theme-toggle";

interface ProfilePhase1PanelProps {
  email: string;
  displayName?: string | null;
}

export function ProfilePhase1Panel({
  email,
  displayName,
}: ProfilePhase1PanelProps) {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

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

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <p className="vault-label">Account</p>
          <CardTitle className="font-display text-[32px] leading-[38px]">
            {displayName || "Your Profile"}
          </CardTitle>
          <CardDescription>{email}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <span className="vault-label">Appearance</span>
            <ThemeToggle variant="segmented" />
          </div>

          <div className="border-t border-line pt-4">
            <Button
              type="button"
              variant="destructive"
              isLoading={signingOut}
              onClick={handleSignOut}
            >
              <LogOut className="size-4" aria-hidden="true" />
              <span>Sign out</span>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
