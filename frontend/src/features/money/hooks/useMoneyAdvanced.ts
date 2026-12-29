import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/api/client';

export interface SubscriptionItem {
  id: number;
  name: string;
  amount: string;
  billing_cycle: 'weekly' | 'monthly' | 'yearly';
  next_billing_date: string;
  wallet_id: number | null;
  is_active: boolean;
  auto_record_expense: boolean;
  reminder_days_before: number;
}

export interface SubscriptionsList {
  items: SubscriptionItem[];
  monthly_equivalent_total: string;
  yearly_equivalent_total: string;
}

export interface SavingGoal {
  id: number;
  name: string;
  target_amount: string;
  current_amount: string;
  deadline: string;
  status: 'active' | 'achieved' | 'paused';
  progress_percent: number;
}

export interface SmartPlanResult {
  remaining_amount: string;
  months_left: number;
  required_monthly: string;
  avg_monthly_income: string;
  avg_monthly_expense: string;
  monthly_subscriptions: string;
  estimated_monthly_surplus: string;
  feasibility: 'feasible' | 'tight' | 'unrealistic';
  recommended_monthly_saving: string;
  suggested_months: number | null;
  suggested_deadline: string | null;
  summary: string;
}

export interface SplitBill {
  id: number;
  title: string;
  total_amount: string;
  tax_and_fee: string;
  bill_date: string;
  items: Array<{ id: number; item_name: string; price: string; assigned_to: string }>;
}

export interface DebtItem {
  id: number;
  type: 'receivable' | 'payable';
  person_name: string;
  amount: string;
  paid_amount: string;
  status: 'unpaid' | 'partial' | 'paid';
  due_date: string | null;
  split_bill_id: number | null;
  note: string | null;
}

export interface FixedInvestment {
  id: number;
  name: string;
  asset_type: 'bond' | 'deposit' | 'gold' | 'mutual_fund';
  principal_amount: string;
  annual_yield_percent: string;
  tax_fee_percent: string;
  admin_fee_monthly: string;
  net_yield_percent: string;
  start_date: string;
  maturity_date: string | null;
  notes: string | null;
  gross_monthly_return: string;
  monthly_fee_deduction: string;
  estimated_monthly_return: string;
  estimated_annual_return: string;
  days_held: number;
  accrued_net_return: string;
  current_value: string;
  maturity_value: string | null;
}

export interface ReceiptScanResult {
  merchant: string;
  date: string;
  subtotal?: string;
  discount?: string;
  total: string;
  tax_and_fee: string;
  category_hint?: string | null;
  payment_method?: string | null;
  engine_used?: string | null;
  items: Array<{ name: string; qty?: number; unit_price?: string | null; price: string }>;
  receipt_image_url: string;
  ocr_status: 'success' | 'failed';
  message: string | null;
}

export function useSubscriptions() {
  return useQuery({
    queryKey: ['subscriptions'],
    queryFn: () => apiFetch<SubscriptionsList>('/subscriptions'),
  });
}

export function useCreateSubscription() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      apiFetch<SubscriptionItem>('/subscriptions', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['subscriptions'] });
      void qc.invalidateQueries({ queryKey: ['calendar-events'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

export function useUpdateSubscription() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }: { id: number } & Record<string, unknown>) =>
      apiFetch<SubscriptionItem>(`/subscriptions/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['subscriptions'] });
      void qc.invalidateQueries({ queryKey: ['calendar-events'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

export function usePaySubscription() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      wallet_id,
      amount,
      note,
      advance_billing_date = true,
    }: {
      id: number;
      wallet_id: number;
      amount?: number;
      note?: string;
      advance_billing_date?: boolean;
    }) =>
      apiFetch<SubscriptionItem>(`/subscriptions/${id}/pay`, {
        method: 'POST',
        body: JSON.stringify({ wallet_id, amount, note, advance_billing_date }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['subscriptions'] });
      void qc.invalidateQueries({ queryKey: ['wallets'] });
      void qc.invalidateQueries({ queryKey: ['transactions'] });
      void qc.invalidateQueries({ queryKey: ['budgets'] });
      void qc.invalidateQueries({ queryKey: ['reports'] });
      void qc.invalidateQueries({ queryKey: ['calendar-events'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

export function useDeleteSubscription() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => apiFetch<void>(`/subscriptions/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['subscriptions'] });
      void qc.invalidateQueries({ queryKey: ['calendar-events'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

export function useSavingGoals() {
  return useQuery({
    queryKey: ['saving-goals'],
    queryFn: () => apiFetch<SavingGoal[]>('/saving-goals'),
  });
}

export function useCreateSavingGoal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      apiFetch<SavingGoal>('/saving-goals', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['saving-goals'] });
      void qc.invalidateQueries({ queryKey: ['calendar-events'] });
    },
  });
}

export function useUpdateSavingGoal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }: { id: number } & Record<string, unknown>) =>
      apiFetch<SavingGoal>(`/saving-goals/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['saving-goals'] });
      void qc.invalidateQueries({ queryKey: ['calendar-events'] });
    },
  });
}

export function useDeleteSavingGoal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => apiFetch<void>(`/saving-goals/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['saving-goals'] });
      void qc.invalidateQueries({ queryKey: ['calendar-events'] });
    },
  });
}

export function useContributeGoal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, amount, wallet_id }: { id: number; amount: number; wallet_id?: number }) =>
      apiFetch<SavingGoal>(`/saving-goals/${id}/contribute`, {
        method: 'POST',
        body: JSON.stringify({ amount, wallet_id: wallet_id ?? null }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['saving-goals'] });
      void qc.invalidateQueries({ queryKey: ['wallets'] });
      void qc.invalidateQueries({ queryKey: ['transactions'] });
    },
  });
}

export function useSmartPlan() {
  return useMutation({
    mutationFn: (payload: { target_amount: number; current_amount: number; deadline: string }) =>
      apiFetch<SmartPlanResult>('/saving-goals/smart-plan', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
  });
}

export function useSplitBills() {
  return useQuery({
    queryKey: ['split-bills'],
    queryFn: () => apiFetch<SplitBill[]>('/split-bills'),
  });
}

export function useCreateSplitBill() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      apiFetch<SplitBill>('/split-bills', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['split-bills'] });
      void qc.invalidateQueries({ queryKey: ['debts'] });
      void qc.invalidateQueries({ queryKey: ['wallets'] });
      void qc.invalidateQueries({ queryKey: ['transactions'] });
    },
  });
}

export function useDeleteSplitBill() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => apiFetch<void>(`/split-bills/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['split-bills'] });
      void qc.invalidateQueries({ queryKey: ['debts'] });
      void qc.invalidateQueries({ queryKey: ['wallets'] });
      void qc.invalidateQueries({ queryKey: ['transactions'] });
    },
  });
}

export function useDebts() {
  return useQuery({
    queryKey: ['debts'],
    queryFn: () => apiFetch<DebtItem[]>('/debts'),
  });
}

export function useCreateDebt() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      apiFetch<DebtItem>('/debts', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['debts'] });
      void qc.invalidateQueries({ queryKey: ['calendar-events'] });
    },
  });
}

export function usePayDebt() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, amount, wallet_id, note }: { id: number; amount: number; wallet_id: number; note?: string }) =>
      apiFetch<DebtItem>(`/debts/${id}/pay`, {
        method: 'POST',
        body: JSON.stringify({ amount, wallet_id, note }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['debts'] });
      void qc.invalidateQueries({ queryKey: ['wallets'] });
      void qc.invalidateQueries({ queryKey: ['transactions'] });
      void qc.invalidateQueries({ queryKey: ['budgets'] });
      void qc.invalidateQueries({ queryKey: ['reports'] });
      void qc.invalidateQueries({ queryKey: ['calendar-events'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

export function useDeleteDebt() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => apiFetch<void>(`/debts/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['debts'] });
      void qc.invalidateQueries({ queryKey: ['calendar-events'] });
    },
  });
}

export function useFixedInvestments() {
  return useQuery({
    queryKey: ['fixed-investments'],
    queryFn: () => apiFetch<FixedInvestment[]>('/fixed-investments'),
  });
}

export function useCreateFixedInvestment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      apiFetch<FixedInvestment>('/fixed-investments', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['fixed-investments'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

export function useUpdateFixedInvestment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }: { id: number } & Record<string, unknown>) =>
      apiFetch<FixedInvestment>(`/fixed-investments/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['fixed-investments'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

export function useDeleteFixedInvestment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => apiFetch<void>(`/fixed-investments/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['fixed-investments'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

export function useScanReceipt() {
  return useMutation({
    mutationFn: (file: File) => {
      const form = new FormData();
      form.append('file', file);
      return apiFetch<ReceiptScanResult>('/receipts/scan', {
        method: 'POST',
        body: form,
      });
    },
  });
}
