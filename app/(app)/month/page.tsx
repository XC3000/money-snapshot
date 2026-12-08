import { Panel } from "@/components/ui/fields";
import { PageHeader } from "@/components/ui/page-header";

export default function MonthPlaceholderPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Calendar" title="Month view" />
      <Panel title="Coming in Phase 3" className="rounded-3xl">
        <p className="text-sm leading-relaxed text-muted-foreground">
          Month switcher, daily spend heatmap calendar, and category comparison
          table will be implemented in Phase 3.
        </p>
      </Panel>
    </div>
  );
}
