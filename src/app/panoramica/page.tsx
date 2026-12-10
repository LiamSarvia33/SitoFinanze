import type { Metadata } from "next";
import { AppShell } from "@/components/AppShell";
import { OverviewClient } from "@/components/overview/OverviewClient";

export const metadata: Metadata = {
  title: "Panoramica · FinancIO",
  description: "Interfaccia estesa FinancIO: saldo, spese, entrate e abbonamenti.",
};

export default function PanoramicaPage() {
  return (
    <AppShell>
      <OverviewClient />
    </AppShell>
  );
}
