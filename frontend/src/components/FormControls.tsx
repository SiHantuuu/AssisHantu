import type { InputHTMLAttributes, SelectHTMLAttributes } from 'react';
import { ChevronDown } from 'lucide-react';
import { formatIDRInputDisplay, sanitizeIDRInput } from '@/lib/formatters';

interface ToggleSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description?: string;
}

export function ToggleSwitch({ checked, onChange, label, description }: ToggleSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="w-full min-h-[44px] flex items-center justify-between gap-3 text-left rounded-lg py-1"
    >
      <div className="min-w-0">
        <p className="text-sm font-medium">{label}</p>
        {description && (
          <p className="text-xs text-[#5C5C57] dark:text-[#9B9B97]">{description}</p>
        )}
      </div>
      <span
        aria-hidden="true"
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200 ${
          checked ? 'bg-[#2563EB]' : 'bg-[#D4D4D0] dark:bg-[#404040]'
        }`}
      >
        <span
          className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-xs transition-transform duration-200 ease-out ${
            checked ? 'translate-x-5.5' : 'translate-x-1'
          }`}
        />
      </span>
    </button>
  );
}

interface SelectFieldProps extends SelectHTMLAttributes<HTMLSelectElement> {
  wrapperClassName?: string;
}

export function SelectField({
  className = '',
  wrapperClassName = '',
  children,
  ...props
}: SelectFieldProps) {
  return (
    <div className={`relative ${wrapperClassName}`}>
      <select
        {...props}
        className={`w-full min-h-[42px] appearance-none rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] pl-3 pr-9 py-2 text-sm font-medium focus:border-[#2563EB] dark:focus:border-[#60A5FA] transition-colors ${className}`}
      >
        {children}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none h-4 w-4 text-[#5C5C57] dark:text-[#9B9B97] absolute right-3 top-1/2 -translate-y-1/2"
      />
    </div>
  );
}

interface CurrencyInputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type' | 'size'> {
  value: string;
  onValueChange: (rawDigits: string) => void;
  currencyPrefix?: string;
  allowZero?: boolean;
  size?: 'sm' | 'md' | 'lg';
  quickAmounts?: number[];
  wrapperClassName?: string;
}

export function CurrencyInput({
  value,
  onValueChange,
  currencyPrefix = 'Rp',
  allowZero = false,
  size = 'md',
  quickAmounts,
  wrapperClassName = '',
  className = '',
  placeholder = '0',
  ...props
}: CurrencyInputProps) {
  const displayValue = formatIDRInputDisplay(value);
  const sizeCls =
    size === 'lg'
      ? 'min-h-[48px] pl-11 pr-3.5 py-2.5 text-lg font-semibold'
      : size === 'sm'
        ? 'min-h-[38px] pl-9 pr-2.5 py-1.5 text-xs font-medium'
        : 'min-h-[42px] pl-10 pr-3 py-2 text-sm font-medium';
  const prefixCls =
    size === 'lg'
      ? 'left-3.5 text-sm font-semibold'
      : size === 'sm'
        ? 'left-2.5 text-xs font-semibold'
        : 'left-3 text-xs font-semibold';

  const currentNum = Number(sanitizeIDRInput(value, true) || '0');

  return (
    <div className={`space-y-1.5 ${wrapperClassName}`}>
      <div className="relative">
        <span
          aria-hidden="true"
          className={`pointer-events-none select-none absolute ${prefixCls} top-1/2 -translate-y-1/2 text-[#5C5C57] dark:text-[#9B9B97]`}
        >
          {currencyPrefix}
        </span>
        <input
          {...props}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          value={displayValue}
          placeholder={placeholder}
          onChange={(e) => {
            const next = sanitizeIDRInput(e.target.value, allowZero);
            onValueChange(next);
          }}
          className={`w-full rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] tabular-nums focus:border-[#2563EB] dark:focus:border-[#60A5FA] transition-colors ${sizeCls} ${className}`}
        />
      </div>
      {quickAmounts && quickAmounts.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {quickAmounts.map((amt) => (
            <button
              key={amt}
              type="button"
              onClick={() => onValueChange(String(currentNum + amt))}
              className="px-2 py-1 rounded-md border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#202020] hover:border-[#2563EB] dark:hover:border-[#60A5FA] text-[11px] font-medium tabular-nums text-[#5C5C57] dark:text-[#9B9B97] hover:text-[#1F1F1F] dark:hover:text-[#ECECEC] transition-colors"
            >
              +{amt >= 1_000_000 ? `${amt / 1_000_000}jt` : `${amt / 1_000}rb`}
            </button>
          ))}
          {currentNum > 0 && (
            <button
              type="button"
              onClick={() => onValueChange(allowZero ? '0' : '')}
              className="px-2 py-1 rounded-md text-[11px] font-medium text-[#5C5C57] dark:text-[#9B9B97] hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
            >
              Reset
            </button>
          )}
        </div>
      )}
    </div>
  );
}
