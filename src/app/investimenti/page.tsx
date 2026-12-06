import type { Metadata } from "next";
import { AppShell } from "@/components/AppShell";
import { InvestimentiClient } from "@/components/investments/InvestimentiClient";

export const metadata: Metadata = {
  title: "Investimenti · SitoFinanze",
  description: "Monitoraggio PAC e portafoglio ETF su Trade Republic.",
};

export default function InvestimentiPage() {
  return (
    <AppShell>
      <InvestimentiClient />
    </AppShell>
  );
}
