"use client";

import { formatEUR } from "@/lib/format";
import type { EnrichedPosition } from "@/lib/types";

interface Props {
  positions: EnrichedPosition[];
  totalValue: number;
}

export function AllocationChart({ positions, totalValue }: Props) {
  if (positions.length === 0 || totalValue <= 0) {
    return (
      <div className="card">
        <div className="section-head">
          <div>
            <h2 className="section-title">Allocazione portafoglio</h2>
            <p className="card-label">Peso % di ogni ETF o asset</p>
          </div>
        </div>
        <p className="empty-state">
          Aggiungi i tuoi ETF o PAC per visualizzare l&apos;allocazione.
        </p>
      </div>
    );
  }

  const radius = 58;
  const circumference = 2 * Math.PI * radius;

  const segments = positions.reduce<
    { pos: EnrichedPosition; dash: number; offset: number }[]
  >((acc, pos) => {
    const prevOffset =
      acc.length > 0
        ? acc[acc.length - 1].offset + acc[acc.length - 1].dash
        : 0;
    const ratio = pos.market_value / totalValue;
    const dash = Math.max(0, ratio * circumference);
    acc.push({ pos, dash, offset: prevOffset });
    return acc;
  }, []);

  return (
    <div className="card">
      <div className="section-head">
        <div>
          <h2 className="section-title">Allocazione portafoglio</h2>
          <p className="card-label">Distribuzione per valore attuale</p>
        </div>
      </div>

      <div className="breakdown-layout">
        <div className="donut-wrap" aria-label="Grafico allocazione portafoglio">
          <svg viewBox="0 0 150 150" className="donut-svg">
            <circle
              cx="75"
              cy="75"
              r={radius}
              fill="none"
              stroke="var(--surface-subtle)"
              strokeWidth="16"
            />
            {segments.map(({ pos, dash, offset }) => (
              <circle
                key={pos.id}
                cx="75"
                cy="75"
                r={radius}
                fill="none"
                stroke={pos.color}
                strokeWidth="16"
                strokeDasharray={`${dash} ${circumference - dash}`}
                strokeDashoffset={-offset}
                transform="rotate(-90 75 75)"
              />
            ))}
          </svg>
          <div className="donut-center">
            <span className="donut-caption">Titoli</span>
            <strong className="donut-total num">{formatEUR(totalValue)}</strong>
          </div>
        </div>

        <ul className="category-bars" style={{ flex: 1, minWidth: 220 }}>
          {positions.map((pos) => {
            const weight = (pos.market_value / totalValue) * 100;
            const isPos = pos.profit_loss >= 0;
            return (
              <li key={pos.id} className="category-bar-item">
                <div className="category-bar-head">
                  <span className="category-bar-name">
                    <span
                      className="dot"
                      style={{ backgroundColor: pos.color }}
                    />
                    <span>{pos.name}</span>
                  </span>
                  <span className="num">
                    <strong>{weight.toFixed(1)}%</strong>
                    <span
                      style={{
                        marginLeft: 8,
                        color: isPos ? "var(--positive)" : "var(--negative)",
                      }}
                    >
                      {isPos ? "+" : ""}
                      {pos.profit_loss_pct.toFixed(2)}%
                    </span>
                  </span>
                </div>
                <div className="progress-track">
                  <div
                    className="progress-fill"
                    style={{
                      width: `${Math.min(100, weight)}%`,
                      backgroundColor: pos.color,
                    }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
