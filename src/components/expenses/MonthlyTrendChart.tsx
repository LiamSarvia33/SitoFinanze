"use client";

import { formatEUR } from "@/lib/format";

export interface MonthlyTrendPoint {
  monthKey: string;
  label: string;
  income: number;
  expense: number;
}

interface Props {
  data: MonthlyTrendPoint[];
}

export function MonthlyTrendChart({ data }: Props) {
  const maxValue = Math.max(
    1,
    ...data.flatMap((d) => [d.income, d.expense])
  );

  const hasAny = data.some((d) => d.income > 0 || d.expense > 0);

  return (
    <div className="card">
      <div className="section-head">
        <div>
          <h2 className="section-title">Andamento mensile</h2>
          <p className="card-label">Entrate vs uscite (ultimi 6 mesi)</p>
        </div>
        <div className="legend">
          <span className="legend-item">
            <span className="dot" style={{ backgroundColor: "var(--positive)" }} />
            Entrate
          </span>
          <span className="legend-item">
            <span className="dot" style={{ backgroundColor: "var(--negative)" }} />
            Uscite
          </span>
        </div>
      </div>

      {!hasAny ? (
        <p className="empty-state">
          Aggiungi o importa i tuoi movimenti per vedere il trend mensile.
        </p>
      ) : (
        <div className="trend-chart" role="img" aria-label="Grafico entrate e uscite degli ultimi 6 mesi">
          {data.map((point) => {
            const incH = Math.round((point.income / maxValue) * 100);
            const expH = Math.round((point.expense / maxValue) * 100);
            return (
              <div
                key={point.monthKey}
                className="trend-col"
                title={`${point.label}\nEntrate: ${formatEUR(point.income)}\nUscite: ${formatEUR(point.expense)}`}
              >
                <div className="trend-bars">
                  <div className="trend-bar-slot">
                    <div
                      className="trend-bar trend-bar-income"
                      style={{ height: `${Math.max(point.income > 0 ? 4 : 0, incH)}%` }}
                    />
                  </div>
                  <div className="trend-bar-slot">
                    <div
                      className="trend-bar trend-bar-expense"
                      style={{ height: `${Math.max(point.expense > 0 ? 4 : 0, expH)}%` }}
                    />
                  </div>
                </div>
                <span className="trend-label">{point.label}</span>
                <span className="trend-sub num">
                  {point.expense > 0 ? `${Math.round(point.expense)}€` : "—"}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
