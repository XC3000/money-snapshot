import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function TransactionsPlaceholderPage() {
  return (
    <Card>
      <CardHeader>
        <p className="vault-label">Transactions</p>
        <CardTitle className="font-display text-[32px] leading-[38px]">
          Coming in Phase 2
        </CardTitle>
        <CardDescription>
          Date-grouped ledger, search, filters, optimistic entry, and 5-second
          undo delete will be implemented in Phase 2.
        </CardDescription>
      </CardHeader>
    </Card>
  );
}
