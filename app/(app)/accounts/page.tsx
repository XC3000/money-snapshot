import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function AccountsPlaceholderPage() {
  return (
    <Card>
      <CardHeader>
        <p className="vault-label">Accounts</p>
        <CardTitle className="font-display text-[32px] leading-[38px]">
          Coming in Phase 2
        </CardTitle>
        <CardDescription>
          Bank, cash, card, UPI wallet, and investment account management will
          be implemented in Phase 2.
        </CardDescription>
      </CardHeader>
    </Card>
  );
}
