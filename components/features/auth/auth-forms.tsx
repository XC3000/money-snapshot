"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { CheckCircle2, Eye, EyeOff, MailCheck } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import {
  forgotPasswordSchema,
  loginSchema,
  resetPasswordSchema,
  signupSchema,
} from "@/lib/validation/auth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

function GoogleGlyph() {
  return (
    <svg className="size-4" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M21.35 11.1H12.18v2.98h5.35c-.23 1.44-1.72 4.22-5.35 4.22-3.22 0-5.85-2.66-5.85-5.95s2.63-5.95 5.85-5.95c1.84 0 3.07.78 3.77 1.45l2.57-2.48C16.89 3.84 14.74 2.9 12.18 2.9 7.04 2.9 2.9 7.04 2.9 12.35s4.14 9.45 9.28 9.45c5.36 0 8.91-3.77 8.91-9.08 0-.61-.07-1.08-.14-1.62Z"
      />
    </svg>
  );
}

function getSafeNext(nextParam: string | null): string {
  if (!nextParam || !nextParam.startsWith("/") || nextParam.startsWith("//")) {
    return "/dashboard";
  }
  return nextParam;
}

function PasswordStrengthHint({ password }: { password: string }) {
  const hasMinLen = password.length >= 8;
  const hasLetter = /[A-Za-z]/.test(password);
  const hasNumber = /[0-9]/.test(password);

  return (
    <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink-2">
      <span className="inline-flex items-center gap-1">
        <CheckCircle2
          className={hasMinLen ? "size-3 text-in" : "size-3 text-ink-3"}
          aria-hidden="true"
        />
        8+ characters
      </span>
      <span className="inline-flex items-center gap-1">
        <CheckCircle2
          className={hasLetter ? "size-3 text-in" : "size-3 text-ink-3"}
          aria-hidden="true"
        />
        1 letter
      </span>
      <span className="inline-flex items-center gap-1">
        <CheckCircle2
          className={hasNumber ? "size-3 text-in" : "size-3 text-ink-3"}
          aria-hidden="true"
        />
        1 number
      </span>
    </div>
  );
}

function GoogleButton({ nextPath }: { nextPath: string }) {
  const [isPending, setIsPending] = useState(false);

  async function handleGoogle() {
    setIsPending(true);
    try {
      const supabase = createClient();
      const origin = window.location.origin;
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${origin}/auth/callback?next=${encodeURIComponent(nextPath)}`,
        },
      });
      if (error) {
        toast.error(error.message);
        setIsPending(false);
      }
    } catch {
      toast.error("Unable to start Google sign-in.");
      setIsPending(false);
    }
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="lg"
      raised
      isLoading={isPending}
      onClick={handleGoogle}
      className="w-full"
    >
      <GoogleGlyph />
      <span>Continue with Google</span>
    </Button>
  );
}

function AuthDivider() {
  return (
    <div className="relative my-5 flex items-center">
      <div className="flex-1 border-t border-line" />
      <span className="px-3 text-xs uppercase tracking-[0.08em] text-ink-2">
        or
      </span>
      <div className="flex-1 border-t border-line" />
    </div>
  );
}

function PasswordInput({
  id,
  value,
  onChange,
  placeholder,
  autoComplete,
  error,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  autoComplete: string;
  error?: string;
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      <Input
        id={id}
        type={visible ? "text" : "password"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        aria-invalid={Boolean(error)}
        className="pr-11"
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Hide password" : "Show password"}
        className="absolute top-1/2 right-2 flex size-8 -translate-y-1/2 items-center justify-center rounded-lg text-ink-2 transition-colors hover:text-ink"
      >
        {visible ? (
          <EyeOff className="size-4" aria-hidden="true" />
        ) : (
          <Eye className="size-4" aria-hidden="true" />
        )}
      </button>
    </div>
  );
}

export function LoginFormCard() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = getSafeNext(searchParams.get("next"));
  const urlError = searchParams.get("error");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{
    email?: string;
    password?: string;
  }>({});
  const [formError, setFormError] = useState<string | null>(urlError);
  const [isPending, setIsPending] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setFieldErrors({
        email: flat.email?.[0],
        password: flat.password?.[0],
      });
      return;
    }

    setFieldErrors({});
    setIsPending(true);

    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithPassword({
        email: parsed.data.email,
        password: parsed.data.password,
      });

      if (error) {
        const msg = error.message.toLowerCase();
        if (msg.includes("email not confirmed")) {
          const friendly =
            "Check your email and confirm your address before signing in.";
          setFormError(friendly);
          toast.error(friendly);
        } else if (msg.includes("invalid login credentials")) {
          const friendly = "Incorrect email or password.";
          setFormError(friendly);
          toast.error(friendly);
        } else {
          setFormError(error.message);
          toast.error(error.message);
        }
        return;
      }

      toast.success("Welcome back");
      router.push(nextPath);
      router.refresh();
    } catch {
      const msg = "Something went wrong while signing in.";
      setFormError(msg);
      toast.error(msg);
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <p className="vault-label">Sign in</p>
        <CardTitle className="font-display text-[32px] leading-[38px]">
          Welcome back
        </CardTitle>
        <CardDescription>
          Access your accounts and monthly money snapshot.
        </CardDescription>
      </CardHeader>

      <CardContent>
        <GoogleButton nextPath={nextPath} />
        <AuthDivider />

        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="login-email">Email</Label>
            <Input
              id="login-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              aria-invalid={Boolean(fieldErrors.email)}
            />
            {fieldErrors.email ? (
              <p className="text-xs text-out">{fieldErrors.email}</p>
            ) : null}
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="login-password">Password</Label>
              <Link
                href="/forgot-password"
                className="text-xs text-ink-2 underline-offset-4 hover:text-ink hover:underline"
              >
                Forgot password?
              </Link>
            </div>
            <PasswordInput
              id="login-password"
              value={password}
              onChange={setPassword}
              autoComplete="current-password"
              error={fieldErrors.password}
            />
            {fieldErrors.password ? (
              <p className="text-xs text-out">{fieldErrors.password}</p>
            ) : null}
          </div>

          {formError ? (
            <p
              role="alert"
              className="rounded-[var(--radius-btn)] border border-out/40 bg-surface-2 px-3.5 py-2.5 text-sm text-out"
            >
              {formError}
            </p>
          ) : null}

          <Button
            type="submit"
            variant="gold"
            size="lg"
            isLoading={isPending}
            className="mt-1 w-full"
          >
            Sign in
          </Button>
        </form>

        <p className="mt-5 text-center text-sm text-ink-2">
          New to Money Snapshot?{" "}
          <Link
            href="/signup"
            className="font-medium text-ink underline underline-offset-4"
          >
            Create an account
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}

export function SignupFormCard() {
  const searchParams = useSearchParams();
  const nextPath = getSafeNext(searchParams.get("next"));

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{
    email?: string;
    password?: string;
  }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [emailSent, setEmailSent] = useState(false);
  const [isPending, setIsPending] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    const parsed = signupSchema.safeParse({ email, password });
    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setFieldErrors({
        email: flat.email?.[0],
        password: flat.password?.[0],
      });
      return;
    }

    setFieldErrors({});
    setIsPending(true);

    try {
      const supabase = createClient();
      const origin = window.location.origin;
      const { error } = await supabase.auth.signUp({
        email: parsed.data.email,
        password: parsed.data.password,
        options: {
          emailRedirectTo: `${origin}/auth/callback?next=${encodeURIComponent("/onboarding")}`,
        },
      });

      if (error) {
        setFormError(error.message);
        toast.error(error.message);
        return;
      }

      setEmailSent(true);
      toast.success("Check your email to confirm your account.");
    } catch {
      const msg = "Could not create your account right now.";
      setFormError(msg);
      toast.error(msg);
    } finally {
      setIsPending(false);
    }
  }

  if (emailSent) {
    return (
      <Card>
        <CardHeader>
          <span className="mb-2 flex size-11 items-center justify-center rounded-full bg-gold-soft text-gold">
            <MailCheck className="size-5" aria-hidden="true" />
          </span>
          <CardTitle className="font-display text-[32px] leading-[38px]">
            Check your email
          </CardTitle>
          <CardDescription>
            We sent a confirmation link to <strong className="text-ink">{email}</strong>.
            Open it to verify your account and start setting up your snapshot.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <Link
            href="/login"
            className="inline-flex h-11 items-center justify-center rounded-[var(--radius-btn)] bg-gold px-4 text-sm font-medium text-primary-foreground"
          >
            Back to sign in
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <p className="vault-label">Create account</p>
        <CardTitle className="font-display text-[32px] leading-[38px]">
          Start your Vault
        </CardTitle>
        <CardDescription>
          Private personal finance tracking in seconds.
        </CardDescription>
      </CardHeader>

      <CardContent>
        <GoogleButton nextPath={nextPath === "/dashboard" ? "/onboarding" : nextPath} />
        <AuthDivider />

        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="signup-email">Email</Label>
            <Input
              id="signup-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              aria-invalid={Boolean(fieldErrors.email)}
            />
            {fieldErrors.email ? (
              <p className="text-xs text-out">{fieldErrors.email}</p>
            ) : null}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="signup-password">Password</Label>
            <PasswordInput
              id="signup-password"
              value={password}
              onChange={setPassword}
              autoComplete="new-password"
              error={fieldErrors.password}
            />
            <PasswordStrengthHint password={password} />
            {fieldErrors.password ? (
              <p className="text-xs text-out">{fieldErrors.password}</p>
            ) : null}
          </div>

          {formError ? (
            <p
              role="alert"
              className="rounded-[var(--radius-btn)] border border-out/40 bg-surface-2 px-3.5 py-2.5 text-sm text-out"
            >
              {formError}
            </p>
          ) : null}

          <Button
            type="submit"
            variant="gold"
            size="lg"
            isLoading={isPending}
            className="mt-1 w-full"
          >
            Create account
          </Button>
        </form>

        <p className="mt-5 text-center text-sm text-ink-2">
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-medium text-ink underline underline-offset-4"
          >
            Sign in
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}

export function ForgotPasswordFormCard() {
  const [email, setEmail] = useState("");
  const [fieldError, setFieldError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [isPending, setIsPending] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    const parsed = forgotPasswordSchema.safeParse({ email });
    if (!parsed.success) {
      setFieldError(parsed.error.flatten().fieldErrors.email?.[0]);
      return;
    }

    setFieldError(undefined);
    setIsPending(true);

    try {
      const supabase = createClient();
      const origin = window.location.origin;
      const { error } = await supabase.auth.resetPasswordForEmail(
        parsed.data.email,
        {
          redirectTo: `${origin}/auth/callback?next=${encodeURIComponent("/reset-password")}`,
        },
      );

      if (error) {
        setFormError(error.message);
        toast.error(error.message);
        return;
      }

      setSent(true);
      toast.success("Password reset link sent.");
    } catch {
      const msg = "Could not send reset email.";
      setFormError(msg);
      toast.error(msg);
    } finally {
      setIsPending(false);
    }
  }

  if (sent) {
    return (
      <Card>
        <CardHeader>
          <span className="mb-2 flex size-11 items-center justify-center rounded-full bg-gold-soft text-gold">
            <MailCheck className="size-5" aria-hidden="true" />
          </span>
          <CardTitle className="font-display text-[32px] leading-[38px]">
            Check your email
          </CardTitle>
          <CardDescription>
            If an account exists for <strong className="text-ink">{email}</strong>, a
            password reset link is on its way.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Link
            href="/login"
            className="inline-flex h-11 w-full items-center justify-center rounded-[var(--radius-btn)] bg-gold px-4 text-sm font-medium text-primary-foreground"
          >
            Back to sign in
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <p className="vault-label">Recovery</p>
        <CardTitle className="font-display text-[32px] leading-[38px]">
          Reset your password
        </CardTitle>
        <CardDescription>
          Enter your email and we will send a link to choose a new password.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="forgot-email">Email</Label>
            <Input
              id="forgot-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              aria-invalid={Boolean(fieldError)}
            />
            {fieldError ? <p className="text-xs text-out">{fieldError}</p> : null}
          </div>

          {formError ? (
            <p
              role="alert"
              className="rounded-[var(--radius-btn)] border border-out/40 bg-surface-2 px-3.5 py-2.5 text-sm text-out"
            >
              {formError}
            </p>
          ) : null}

          <Button
            type="submit"
            variant="gold"
            size="lg"
            isLoading={isPending}
            className="w-full"
          >
            Send reset link
          </Button>
        </form>

        <p className="mt-5 text-center text-sm text-ink-2">
          Remembered it?{" "}
          <Link
            href="/login"
            className="font-medium text-ink underline underline-offset-4"
          >
            Sign in
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}

export function ResetPasswordFormCard() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{
    password?: string;
    confirmPassword?: string;
  }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    const parsed = resetPasswordSchema.safeParse({ password, confirmPassword });
    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setFieldErrors({
        password: flat.password?.[0],
        confirmPassword: flat.confirmPassword?.[0],
      });
      return;
    }

    setFieldErrors({});
    setIsPending(true);

    try {
      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({
        password: parsed.data.password,
      });

      if (error) {
        setFormError(error.message);
        toast.error(error.message);
        return;
      }

      toast.success("Password updated");
      router.push("/dashboard");
      router.refresh();
    } catch {
      const msg = "Could not update password.";
      setFormError(msg);
      toast.error(msg);
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <p className="vault-label">Security</p>
        <CardTitle className="font-display text-[32px] leading-[38px]">
          Choose a new password
        </CardTitle>
        <CardDescription>
          Pick a strong password for your Money Snapshot account.
        </CardDescription>
      </CardHeader>

      <CardContent>
        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="reset-password">New password</Label>
            <PasswordInput
              id="reset-password"
              value={password}
              onChange={setPassword}
              autoComplete="new-password"
              error={fieldErrors.password}
            />
            <PasswordStrengthHint password={password} />
            {fieldErrors.password ? (
              <p className="text-xs text-out">{fieldErrors.password}</p>
            ) : null}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="reset-confirm">Confirm password</Label>
            <PasswordInput
              id="reset-confirm"
              value={confirmPassword}
              onChange={setConfirmPassword}
              autoComplete="new-password"
              error={fieldErrors.confirmPassword}
            />
            {fieldErrors.confirmPassword ? (
              <p className="text-xs text-out">{fieldErrors.confirmPassword}</p>
            ) : null}
          </div>

          {formError ? (
            <p
              role="alert"
              className="rounded-[var(--radius-btn)] border border-out/40 bg-surface-2 px-3.5 py-2.5 text-sm text-out"
            >
              {formError}
            </p>
          ) : null}

          <Button
            type="submit"
            variant="gold"
            size="lg"
            isLoading={isPending}
            className="w-full"
          >
            Update password
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
