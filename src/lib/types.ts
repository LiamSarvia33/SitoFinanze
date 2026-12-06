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
