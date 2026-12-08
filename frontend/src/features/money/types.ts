export interface Wallet {
  id: number;
  name: string;
  type: 'bank' | 'ewallet' | 'cash';
  balance: string;
  color: string | null;
  icon: string | null;
  monthly_income: string;
  monthly_expense: string;
  created_at: string;
}

export interface WalletsSummary {
  items: Wallet[];
  total_balance: string;
  total_monthly_income: string;
  total_monthly_expense: string;
}

export interface MoneyCategory {
  id: number;
  name: string;
  type: 'income' | 'expense';
  icon: string | null;
  color: string | null;
}

export interface Transaction {
  id: number;
  type: 'income' | 'expense' | 'transfer';
  amount: string;
  admin_fee: string;
  wallet_id: number;
  target_wallet_id: number | null;
  category_id: number | null;
  is_recurring_salary: boolean;
  transaction_date: string;
  note: string | null;
  location_name: string | null;
  latitude: string | null;
  longitude: string | null;
  receipt_image_url: string | null;
  created_at: string;
}

export interface TransactionListResponse {
  items: Transaction[];
  total: number;
  limit: number;
  offset: number;
}

export interface BudgetStatus {
  id: number;
  category_id: number;
  category_name: string;
  category_color: string | null;
  month_year: string;
  limit_amount: string;
  spent_amount: string;
  remaining_amount: string;
  percent: number;
  status: 'safe' | 'warning' | 'overbudget';
}

export interface ReportsOverview {
  month_year: string;
  expense_by_category: Array<{
    category_id: number | null;
    category_name: string;
    color: string;
    total: string;
  }>;
  monthly_cashflow: Array<{
    month_year: string;
    income: string;
    expense: string;
    savings_rate_percent: number;
  }>;
}
