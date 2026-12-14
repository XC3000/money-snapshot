"use client";

import { Button } from "@/components/ui/button";
import { signOutAndReload } from "@/lib/auth/sign-out";
import { toast } from "sonner";

export function LogoutButton() {
  const logout = async () => {
    const error = await signOutAndReload();
    if (error) toast.error(error);
  };

  return <Button onClick={logout}>Logout</Button>;
}
