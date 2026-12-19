import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/api/client';
import type {
  BudgetStatus,
  MoneyCategory,
  ReportsOverview,
  Transaction,
  TransactionListResponse,
  Wallet,
  WalletsSummary,
} from '@/features/money/types';

export function useWallets(period: 'monthly' | 'daily' = 'monthly') {
  return useQuery({
    queryKey: ['wallets', period],
    queryFn: () => apiFetch<WalletsSummary>(`/wallets?period=${period}`),
  });
}

export function useCreateWallet() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: { name: string; type: 'bank' | 'ewallet' | 'cash'; initial_balance: number; color?: string }) =>
      apiFetch<Wallet>('/wallets', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['wallets'] });
      void qc.invalidateQueries({ queryKey: ['transactions'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

export function useDeleteWallet() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => apiFetch<void>(`/wallets/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['wallets'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

export function useCategories(type?: 'income' | 'expense') {
  return useQuery({
    queryKey: ['categories', type ?? 'all'],
    queryFn: () => apiFetch<MoneyCategory[]>(type ? `/categories?type=${type}` : '/categories'),
  });
}

export function useCreateCategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: { name: string; type: 'income' | 'expense'; color?: string; icon?: string }) =>
      apiFetch<MoneyCategory>('/categories', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['categories'] });
    },
  });
}

export function useDeleteCategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => apiFetch<void>(`/categories/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['categories'] });
      void qc.invalidateQueries({ queryKey: ['budgets'] });
      void qc.invalidateQueries({ queryKey: ['transactions'] });
    },
  });
}

export function useTransactions(params: {
  month?: string;
  type?: string;
  wallet_id?: number;
  search?: string;
}) {
  const qs = new URLSearchParams();
  if (params.month) qs.set('month', params.month);
  if (params.type) qs.set('type', params.type);
  if (params.wallet_id) qs.set('wallet_id', String(params.wallet_id));
  if (params.search) qs.set('search', params.search);

  return useQuery({
    queryKey: ['transactions', params],
    queryFn: () => apiFetch<TransactionListResponse>(`/transactions?${qs.toString()}`),
  });
}

export function useCreateTransaction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      apiFetch<Transaction>('/transactions', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['transactions'] });
      void qc.invalidateQueries({ queryKey: ['wallets'] });
      void qc.invalidateQueries({ queryKey: ['budgets'] });
      void qc.invalidateQueries({ queryKey: ['reports'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

export function useDeleteTransaction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => apiFetch<void>(`/transactions/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['transactions'] });
      void qc.invalidateQueries({ queryKey: ['wallets'] });
      void qc.invalidateQueries({ queryKey: ['budgets'] });
      void qc.invalidateQueries({ queryKey: ['reports'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

export function useBudgets(monthYear: string) {
  return useQuery({
    queryKey: ['budgets', monthYear],
    queryFn: () => apiFetch<BudgetStatus[]>(`/budgets?month=${monthYear}`),
  });
}

export function useUpsertBudget() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: { category_id: number; month_year: string; limit_amount: number }) =>
      apiFetch<BudgetStatus>('/budgets', { method: 'PUT', body: JSON.stringify(payload) }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['budgets'] });
    },
  });
}

export function useDeleteBudget() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => apiFetch<void>(`/budgets/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['budgets'] });
    },
  });
}

export function useReportsOverview(months = 6) {
  return useQuery({
    queryKey: ['reports', months],
    queryFn: () => apiFetch<ReportsOverview>(`/reports/overview?months=${months}`),
  });
}
