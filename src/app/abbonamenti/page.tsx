import type { Metadata } from "next";
import { AppShell } from "@/components/AppShell";
import { AbbonamentiClient } from "@/components/subscriptions/AbbonamentiClient";

export const metadata: Metadata = {
  title: "Abbonamenti · SitoFinanze",
  description:
    "Gestione abbonamenti e investimenti ricorrenti automatici su Conto e Contanti.",
};

export default function AbbonamentiPage() {
  return (
    <AppShell>
      <AbbonamentiClient />
    </AppShell>
  );
}
