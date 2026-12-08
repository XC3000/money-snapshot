import { redirect } from "next/navigation";

export default function LegacyAuthUpdatePasswordRedirect() {
  redirect("/reset-password");
}
