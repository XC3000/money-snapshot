"use client";

import { LogOut, Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui/fields";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/page-header";
import { applyThemeWithTransition } from "@/components/ui/theme-toggle";
import { cn } from "@/lib/utils";

interface ProfilePhase1PanelProps {
  email: string;
  displayName?: string | null;
}

export function ProfilePhase1Panel({
  email,
  displayName,
}: ProfilePhase1PanelProps) {
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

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

  const themeOptions = [
    { value: "system", label: "System", icon: Monitor },
    { value: "light", label: "Light", icon: Sun },
    { value: "dark", label: "Dark", icon: Moon },
  ] as const;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Profile" title={displayName || "Your Profile"} />

      <div className="stagger grid gap-4 lg:grid-cols-2">
        <Panel title="Your details" className="rounded-3xl">
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="p-name">Name</Label>
              <Input
                id="p-name"
                value={displayName || "—"}
                readOnly
                disabled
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
          </div>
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

          <div className="mt-2 border-t border-border pt-4">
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
        </Panel>
      </div>
    </div>
  );
}
