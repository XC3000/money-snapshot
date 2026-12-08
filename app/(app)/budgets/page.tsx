import { Panel } from "@/components/ui/fields";
import { PageHeader } from "@/components/ui/page-header";

export default function BudgetsPlaceholderPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Planning" title="Budgets" />
      <Panel title="Coming in Phase 4" className="rounded-3xl">
        <p className="text-sm leading-relaxed text-muted-foreground">
          Monthly category limits, one-tap copy from last month, and progress
          bars will be implemented in Phase 4.
        </p>
      </Panel>
    </div>
  );
}
