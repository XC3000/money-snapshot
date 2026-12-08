import { redirect } from "next/navigation";

export default function LegacyAuthForgotRedirect() {
  redirect("/forgot-password");
}
