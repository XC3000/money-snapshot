import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function BudgetsPlaceholderPage() {
  return (
    <Card>
      <CardHeader>
        <p className="vault-label">Budgets</p>
        <CardTitle className="font-display text-[32px] leading-[38px]">
          Coming in Phase 4
        </CardTitle>
        <CardDescription>
          Monthly category limits, one-tap copy from last month, and progress
          indicators will be implemented in Phase 4.
        </CardDescription>
      </CardHeader>
    </Card>
  );
}
