export type AccountType = "bank" | "cash" | "card" | "other";
export type TransactionType = "expense" | "income";
export type RecurringFrequency = "weekly" | "biweekly" | "monthly" | "yearly";

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  initial_balance: number;
  is_default: boolean;
  created_at: string;
}

export interface Category {
  id: string;
  name: string;
  type: TransactionType;
  color: string;
  monthly_budget: number | null;
  created_at: string;
}

export interface Transaction {
  id: string;
  date: string; // YYYY-MM-DD
  type: TransactionType;
  amount: number;
  account_id: string | null;
  category_id: string | null;
  description: string;
  is_recurring: boolean;
  created_at: string;
}

export interface RecurringRule {
  id: string;
  name: string;
  type: TransactionType;
  amount: number;
  account_id: string | null;
  category_id: string | null;
  frequency: RecurringFrequency;
  day_of_month: number | null;
  next_run_date: string;
  active: boolean;
  created_at: string;
}

export interface ExpensesBootstrapResponse {
  dbReady: boolean;
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  recurringRules: RecurringRule[];
  monthlyBudget: number;
}

export type AssetType = "etf" | "stock" | "bond" | "crypto" | "other";
export type PacFrequency = "weekly" | "twice_monthly" | "monthly" | "quarterly";

export interface InvestmentPosition {
  id: string;
  name: string;
  ticker: string;
  isin: string;
  asset_type: AssetType;
  shares: number;
  avg_price: number;
  manual_price: number | null;
  currency: string;
  has_pac: boolean;
  pac_amount: number | null;
  pac_frequency: PacFrequency | null;
  pac_next_date: string | null;
  color: string;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface EnrichedPosition extends InvestmentPosition {
  current_price: number;
  price_source: "live" | "manual" | "avg";
  invested_value: number;
  market_value: number;
  profit_loss: number;
  profit_loss_pct: number;
  monthly_pac_equivalent: number;
}

export interface InvestmentContribution {
  id: string;
  position_id: string;
  date: string;
  amount: number;
  shares: number;
  price_per_share: number;
  notes: string;
  created_at: string;
}

export interface InvestmentsBootstrapResponse {
  dbReady: boolean;
  positions: EnrichedPosition[];
  contributions: InvestmentContribution[];
  trCashBalance: number;
  realizedPnl: number;
  summary: {
    totalMarketValue: number;
    totalInvested: number;
    openProfitLoss: number;
    totalProfitLoss: number;
    totalProfitLossPct: number;
    monthlyPacTotal: number;
    activePacCount: number;
  };
}
