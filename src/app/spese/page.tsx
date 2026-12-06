import { Suspense } from "react";
import type { Metadata } from "next";
import { AppShell } from "@/components/AppShell";
import { SpeseClient } from "@/components/expenses/SpeseClient";

export const metadata: Metadata = {
  title: "Spese · SitoFinanze",
  description: "Gestione spese, entrate, categorie, budget e import CSV Monefy.",
};

export default function SpesePage() {
  return (
    <AppShell>
      <Suspense fallback={null}>
        <SpeseClient />
      </Suspense>
    </AppShell>
  );
}
