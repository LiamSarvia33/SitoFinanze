"use client";

import { CategoryIcon } from "@/components/CategoryIcon";
import { formatEUR } from "@/lib/format";
import type { TransactionType } from "@/lib/types";

export interface CategoryBreakdownItem {
  id: string;
  name: string;
  color: string;
  total: number;
  count: number;
  budget: number | null;
}

interface Props {
  mode: TransactionType;
  onModeChange: (mode: TransactionType) => void;
  items: CategoryBreakdownItem[];
  totalAmount: number;
  selectedCategoryId: string;
  onSelectCategory: (id: string) => void;
}

export function CategoryBreakdownChart({
  mode,
  onModeChange,
  items,
  totalAmount,
  selectedCategoryId,
  onSelectCategory,
}: Props) {
  const isIncome = mode === "income";
  const title = isIncome ? "Da dove guadagni" : "Dove spendi";
  const subtitle = isIncome
    ? "Entrate per categoria (clicca per filtrare)"
    : "Uscite per categoria (clicca per filtrare)";

  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  const topCategory = items[0];
  const bottomCategory = items.length > 1 ? items[items.length - 1] : null;

  const segments =
    totalAmount > 0
      ? items.reduce<
          { item: CategoryBreakdownItem; dash: number; offset: number }[]
        >((acc, item) => {
          const prevOffset =
            acc.length > 0
              ? acc[acc.length - 1].offset + acc[acc.length - 1].dash
              : 0;
          const ratio = item.total / totalAmount;
          const dash = Math.max(0, ratio * circumference);
          acc.push({ item, dash, offset: prevOffset });
          return acc;
        }, [])
      : [];

  return (
    <div className="card">
      <div className="section-head">
        <div>
          <h2 className="section-title">{title}</h2>
          <p className="card-label">{subtitle}</p>
        </div>

        <div
          className="segmented"
          style={{ width: "auto", minWidth: 156, flexShrink: 0 }}
        >
          <button
            type="button"
            className={`segmented-btn ${!isIncome ? "active" : ""}`}
            style={{ padding: "5px 10px", fontSize: "0.78rem" }}
            onClick={() => onModeChange("expense")}
          >
            Uscite
          </button>
          <button
            type="button"
            className={`segmented-btn ${isIncome ? "active" : ""}`}
            style={{ padding: "5px 10px", fontSize: "0.78rem" }}
            onClick={() => onModeChange("income")}
          >
            Entrate
          </button>
        </div>
      </div>

      {items.length === 0 || totalAmount <= 0 ? (
        <p className="empty-state">
          {isIncome
            ? "Nessuna entrata registrata in questo periodo."
            : "Nessuna uscita registrata in questo periodo."}
        </p>
      ) : (
        <>
          <div className="breakdown-layout">
            <div
              className="donut-wrap"
              aria-label={
                isIncome
                  ? "Grafico a ciambella delle entrate"
                  : "Grafico a ciambella delle spese"
              }
            >
              <svg viewBox="0 0 150 150" className="donut-svg">
                <circle
                  cx="75"
                  cy="75"
                  r={radius}
                  fill="none"
                  stroke="var(--surface-subtle)"
                  strokeWidth="16"
                />
                {segments.map(({ item, dash, offset }) => (
                  <circle
                    key={item.id}
                    cx="75"
                    cy="75"
                    r={radius}
                    fill="none"
                    stroke={item.color}
                    strokeWidth="16"
                    strokeDasharray={`${dash} ${circumference - dash}`}
                    strokeDashoffset={-offset}
                    transform="rotate(-90 75 75)"
                  />
                ))}
              </svg>
              <div className="donut-center">
                <span className="donut-caption">Totale</span>
                <strong
                  className="donut-total num"
                  style={{
                    color: isIncome ? "var(--positive)" : "var(--text)",
                  }}
                >
                  {formatEUR(totalAmount)}
                </strong>
              </div>
            </div>

            <div className="breakdown-highlights">
              <div className="highlight-row">
                <span className="card-label">
                  {isIncome ? "Entrata maggiore" : "Spesa maggiore"}
                </span>
                <div className="highlight-val">
                  <CategoryIcon
                    name={topCategory.name}
                    color={topCategory.color}
                    size={22}
                  />
                  <strong>{topCategory.name}</strong>
                  <span className="num text-muted">
                    {formatEUR(topCategory.total)} (
                    {Math.round((topCategory.total / totalAmount) * 100)}%)
                  </span>
                </div>
              </div>

              {bottomCategory ? (
                <div className="highlight-row">
                  <span className="card-label">
                    {isIncome ? "Entrata minore" : "Spesa minore"}
                  </span>
                  <div className="highlight-val">
                    <CategoryIcon
                      name={bottomCategory.name}
                      color={bottomCategory.color}
                      size={22}
                    />
                    <strong>{bottomCategory.name}</strong>
                    <span className="num text-muted">
                      {formatEUR(bottomCategory.total)} (
                      {Math.max(
                        1,
                        Math.round((bottomCategory.total / totalAmount) * 100)
                      )}
                      %)
                    </span>
                  </div>
                </div>
              ) : null}
            </div>
          </div>

          <ul className="category-bars">
            {items.map((item) => {
              const pct = (item.total / totalAmount) * 100;
              const overBudget =
                !isIncome &&
                item.budget !== null &&
                item.budget > 0 &&
                item.total > item.budget;
              const isSelected = selectedCategoryId === item.id;
              return (
                <li
                  key={item.id}
                  className="category-bar-item"
                  onClick={() =>
                    item.id !== "uncategorized" &&
                    onSelectCategory(isSelected ? "all" : item.id)
                  }
                  style={{
                    cursor:
                      item.id !== "uncategorized" ? "pointer" : "default",
                    padding: "6px 8px",
                    margin: "0 -8px",
                    borderRadius: "var(--radius-sm)",
                    background: isSelected
                      ? "var(--surface-subtle)"
                      : "transparent",
                    outline: isSelected
                      ? "1px solid var(--accent)"
                      : "1px solid transparent",
                  }}
                >
                  <div className="category-bar-head">
                    <span className="category-bar-name">
                      <CategoryIcon
                        name={item.name}
                        color={item.color}
                        size={24}
                      />
                      <span>{item.name}</span>
                      <span className="count-pill">{item.count}</span>
                    </span>
                    <span className="category-bar-meta num">
                      <strong
                        style={{
                          color: isIncome ? "var(--positive)" : "var(--text)",
                        }}
                      >
                        {formatEUR(item.total)}
                      </strong>
                      <span className="text-muted"> · {pct.toFixed(0)}%</span>
                    </span>
                  </div>
                  <div className="progress-track">
                    <div
                      className="progress-fill"
                      style={{
                        width: `${Math.min(100, pct)}%`,
                        backgroundColor: overBudget
                          ? "var(--negative)"
                          : item.color,
                      }}
                    />
                  </div>
                  {!isIncome && item.budget !== null && item.budget > 0 ? (
                    <p
                      className="budget-hint num"
                      style={{
                        color: overBudget
                          ? "var(--negative)"
                          : "var(--text-muted)",
                      }}
                    >
                      Budget: {formatEUR(item.budget)}{" "}
                      {overBudget ? "(superato)" : ""}
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
