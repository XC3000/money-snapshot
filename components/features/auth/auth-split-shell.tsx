import Image from "next/image";
import Link from "next/link";
import { ThemeToggle } from "@/components/ui/theme-toggle";

export function AuthSplitShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <div className="flex flex-col px-6 py-6 md:px-12">
        <header className="flex items-center justify-between">
          <Link href="/login" className="flex items-center gap-2">
            <span
              className="flex size-8 items-center justify-center rounded-lg bg-primary font-heading text-lg font-bold text-primary-foreground"
              aria-hidden="true"
            >
              ₹
            </span>
            <span className="font-heading text-lg font-semibold">Paisa</span>
          </Link>
          <ThemeToggle />
        </header>

        <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">
          {children}
        </main>

        <p className="text-center text-xs text-muted-foreground">
          Amounts are shown in Indian rupees.
        </p>
      </div>

      <aside className="relative hidden overflow-hidden bg-primary lg:block">
        <Image
          src="/images/auth-still-life.png"
          alt=""
          fill
          priority
          sizes="50vw"
          className="object-cover"
        />
        <div className="absolute inset-x-8 bottom-8 flex flex-col gap-2 rounded-2xl bg-card/90 p-5 text-card-foreground backdrop-blur">
          <p className="font-heading text-xl font-semibold text-balance">
            Know where every rupee went, in one calm glance.
          </p>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Budgets, accounts and a colourful month view — built for how you
            actually spend.
          </p>
        </div>
      </aside>
    </div>
  );
}
