"use client";

import Image from "next/image";
import {
  ArrowLeftRight,
  Briefcase,
  Tag,
  UtensilsCrossed,
} from "lucide-react";

const CATEGORY_IMAGE_MAP: Record<string, string> = {
  abbigliamento: "/icons/categories/abbigliamento.png",
  vestiti: "/icons/categories/abbigliamento.png",
  abbonamenti: "/icons/categories/abbonamenti.png",
  abbonamento: "/icons/categories/abbonamenti.png",
  auto: "/icons/categories/auto.png",
  macchina: "/icons/categories/auto.png",
  benzina: "/icons/categories/auto.png",
  barbiere: "/icons/categories/barbiere.png",
  parrucchiere: "/icons/categories/barbiere.png",
  gym: "/icons/categories/gym.png",
  palestra: "/icons/categories/gym.png",
  sport: "/icons/categories/gym.png",
  intrattenimento: "/icons/categories/intrattenimento.png",
  svago: "/icons/categories/intrattenimento.png",
  investimenti: "/icons/categories/investimenti.png",
  investimento: "/icons/categories/investimenti.png",
  mangiare: "/icons/categories/mangiare.png",
  cibo: "/icons/categories/mangiare.png",
  pareggiare: "/icons/categories/pareggiare.png",
  pareggio: "/icons/categories/pareggiare.png",
  regali: "/icons/categories/regali.png",
  regalo: "/icons/categories/regali.png",
  sigarette: "/icons/categories/sigarette.png",
  tabacchi: "/icons/categories/sigarette.png",
  trasporti: "/icons/categories/trasporti.png",
  trasporto: "/icons/categories/trasporti.png",
  altro: "/icons/categories/altro.png",
  lavoro: "/icons/categories/lavoro.png",
  osteria: "/icons/categories/osteria.png",
  skincare: "/icons/categories/skincare.png",
  "skin care": "/icons/categories/skincare.png",
};

interface Props {
  name: string;
  color?: string;
  size?: number;
}

export function CategoryIcon({
  name,
  color = "#64748b",
  size = 28,
}: Props) {
  const key = name.trim().toLowerCase();
  const src = CATEGORY_IMAGE_MAP[key];

  if (src) {
    return (
      <Image
        src={src}
        alt=""
        width={size}
        height={size}
        unoptimized
        style={{
          width: size,
          height: size,
          borderRadius: Math.max(5, Math.round(size * 0.22)),
          flexShrink: 0,
          display: "block",
          objectFit: "cover",
        }}
      />
    );
  }

  const iconSize = Math.max(12, Math.round(size * 0.54));
  const FallbackIcon =
    key === "osteria"
      ? UtensilsCrossed
      : key === "lavoro"
        ? Briefcase
        : key === "trasferimento"
          ? ArrowLeftRight
          : Tag;

  return (
    <span
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        borderRadius: Math.max(5, Math.round(size * 0.22)),
        backgroundColor: color,
        color: "#ffffff",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
      }}
    >
      <FallbackIcon size={iconSize} strokeWidth={2} />
    </span>
  );
}
