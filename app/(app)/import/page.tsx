import { Suspense } from "react";
import { BankImportView } from "@/components/features/bank-import/bank-import-view";
import { Skeleton } from "@/components/ui/skeleton";
import { requireAuthSession } from "@/lib/supabase/auth-context";

interface ImportSearchParams {
  title?: string;
  text?: string;
  url?: string;
}

async function ImportContent({
  searchParams,
}: {
  searchParams: Promise<ImportSearchParams>;
}) {
  const [params] = await Promise.all([searchParams, requireAuthSession()]);

  const sharedParts = [params.title, params.text, params.url]
    .map((part) => part?.trim())
    .filter((part): part is string => Boolean(part));

  return <BankImportView initialText={sharedParts.join("\n")} />;
}

export default function ImportPage({
  searchParams,
}: {
  searchParams: Promise<ImportSearchParams>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-4">
          <Skeleton className="h-12 w-56" />
          <Skeleton className="h-44 w-full rounded-3xl" />
          <Skeleton className="h-48 w-full rounded-2xl" />
        </div>
      }
    >
      <ImportContent searchParams={searchParams} />
    </Suspense>
  );
}
