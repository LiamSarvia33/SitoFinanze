import { AppShell } from "@/components/AppShell";
import { OverviewClient } from "@/components/overview/OverviewClient";

export default function HomePage() {
  return (
    <AppShell>
      <OverviewClient />
    </AppShell>
  );
}
