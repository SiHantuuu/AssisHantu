import {
  Children,
  Fragment,
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type InputHTMLAttributes,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
  type SelectHTMLAttributes,
} from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';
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

interface ParsedOption {
  kind: 'option';
  value: string;
  label: string;
  disabled: boolean;
}

interface ParsedGroup {
  kind: 'group';
  label: string;
}

type ParsedEntry = ParsedOption | ParsedGroup;

function extractNodeText(node: ReactNode): string {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(extractNodeText).join('');
  if (isValidElement(node)) {
    const props = node.props as { children?: ReactNode };
    return extractNodeText(props.children);
  }
  return '';
}

function parseSelectChildren(children: ReactNode): ParsedEntry[] {
  const result: ParsedEntry[] = [];
  const walk = (nodes: ReactNode) => {
    Children.forEach(nodes, (child) => {
      if (!isValidElement(child)) return;
      if (child.type === Fragment) {
        const fragProps = child.props as { children?: ReactNode };
        walk(fragProps.children);
        return;
      }
      const el = child as ReactElement<{
        value?: string | number | readonly string[];
        disabled?: boolean;
        label?: string;
        children?: ReactNode;
      }>;
      if (el.type === 'optgroup') {
        if (el.props.label) {
          result.push({ kind: 'group', label: el.props.label });
        }
        walk(el.props.children);
        return;
      }
      if (el.type === 'option') {
        const label = extractNodeText(el.props.children).trim();
        const rawVal = el.props.value;
        const value = rawVal !== undefined ? String(rawVal) : label;
        result.push({
          kind: 'option',
          value,
          label: label || value,
          disabled: Boolean(el.props.disabled),
        });
      }
    });
  };
  walk(children);
  return result;
}

interface SelectFieldProps extends SelectHTMLAttributes<HTMLSelectElement> {
  wrapperClassName?: string;
  fieldSize?: 'sm' | 'md';
}

export function SelectField({
  className = '',
  wrapperClassName = '',
  fieldSize = 'md',
  children,
  value,
  defaultValue,
  onChange,
  disabled = false,
  required = false,
  name,
  id,
  title,
  'aria-label': ariaLabel,
}: SelectFieldProps) {
  const generatedId = useId();
  const listboxId = `${generatedId}-listbox`;
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const entries = useMemo(() => parseSelectChildren(children), [children]);
  const options = useMemo(
    () => entries.filter((e): e is ParsedOption => e.kind === 'option'),
    [entries],
  );

  const isControlled = value !== undefined;
  const [internalValue, setInternalValue] = useState<string>(() => {
    if (defaultValue !== undefined) return String(defaultValue);
    return options[0]?.value ?? '';
  });

  const currentValue = isControlled ? String(value ?? '') : internalValue;
  const selectedOption = options.find((o) => o.value === currentValue) ?? options[0];

  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number>(-1);
  const [menuStyle, setMenuStyle] = useState<{
    top?: number;
    bottom?: number;
    left: number;
    width: number;
    maxHeight: number;
  } | null>(null);

  const updatePosition = useCallback(() => {
    const btn = triggerRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const vh = window.innerHeight;
    const vw = window.innerWidth;
    const spaceBelow = vh - rect.bottom - 10;
    const spaceAbove = rect.top - 10;
    const openUp = spaceBelow < 180 && spaceAbove > spaceBelow;
    const maxHeight = Math.max(120, Math.min(264, openUp ? spaceAbove - 6 : spaceBelow - 6));
    const desiredWidth = Math.max(rect.width, 160);
    const width = Math.min(desiredWidth, vw - 16);
    const left = Math.max(8, Math.min(rect.left, vw - width - 8));

    setMenuStyle(
      openUp
        ? { bottom: vh - rect.top + 6, left, width, maxHeight }
        : { top: rect.bottom + 6, left, width, maxHeight },
    );
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    const currentIdx = options.findIndex((o) => o.value === currentValue && !o.disabled);
    const firstEnabled = options.findIndex((o) => !o.disabled);
    setActiveIndex(currentIdx >= 0 ? currentIdx : firstEnabled);
  }, [open, updatePosition, options, currentValue]);

  useEffect(() => {
    if (!open) return;
    const handleScrollOrResize = () => updatePosition();
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    return () => {
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [open, updatePosition]);

  // Keep active option visible inside scrollable popover
  useEffect(() => {
    if (!open || activeIndex < 0) return;
    const el = menuRef.current?.querySelector<HTMLElement>(`[data-opt-index="${activeIndex}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [open, activeIndex]);

  const commitValue = (nextValue: string) => {
    if (!isControlled) setInternalValue(nextValue);
    if (onChange) {
      const synthetic = {
        target: { value: nextValue, name: name ?? '' },
        currentTarget: { value: nextValue, name: name ?? '' },
      } as ChangeEvent<HTMLSelectElement>;
      onChange(synthetic);
    }
    setOpen(false);
    triggerRef.current?.focus();
  };

  const moveHighlight = (delta: number) => {
    if (options.length === 0) return;
    let idx = activeIndex;
    for (let step = 0; step < options.length; step++) {
      idx = (idx + delta + options.length) % options.length;
      if (!options[idx].disabled) {
        setActiveIndex(idx);
        return;
      }
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      return;
    }
    if (e.key === 'Tab') {
      setOpen(false);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      moveHighlight(1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      moveHighlight(-1);
    } else if (e.key === 'Home') {
      e.preventDefault();
      const first = options.findIndex((o) => !o.disabled);
      if (first >= 0) setActiveIndex(first);
    } else if (e.key === 'End') {
      e.preventDefault();
      for (let i = options.length - 1; i >= 0; i--) {
        if (!options[i].disabled) {
          setActiveIndex(i);
          break;
        }
      }
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const opt = options[activeIndex];
      if (opt && !opt.disabled) {
        commitValue(opt.value);
      }
    }
  };

  const sizeClasses =
    fieldSize === 'sm'
      ? 'min-h-[34px] pl-2.5 pr-7 py-1 text-xs rounded-lg'
      : 'min-h-[42px] pl-3 pr-9 py-2 text-sm rounded-lg';

  let optionCursor = -1;

  return (
    <div className={`relative ${wrapperClassName}`}>
      {required && (
        <input
          type="text"
          tabIndex={-1}
          aria-hidden="true"
          required
          value={currentValue}
          onChange={() => {}}
          className="sr-only"
        />
      )}
      <button
        ref={triggerRef}
        id={id}
        name={name}
        type="button"
        disabled={disabled}
        title={title}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        onClick={() => {
          if (!disabled) setOpen((prev) => !prev);
        }}
        onKeyDown={handleKeyDown}
        className={`w-full flex items-center justify-between gap-2 text-left border bg-[#FFFFFF] dark:bg-[#191919] text-[#1F1F1F] dark:text-[#ECECEC] font-medium transition-colors disabled:opacity-55 disabled:cursor-not-allowed ${
          open
            ? 'border-[#2563EB] dark:border-[#60A5FA]'
            : 'border-[#D4D4D0] dark:border-[#404040] hover:border-[#9B9B97] dark:hover:border-[#5C5C57]'
        } ${sizeClasses} ${className}`}
      >
        <span className="truncate">{selectedOption?.label ?? ''}</span>
        <ChevronDown
          aria-hidden="true"
          className={`pointer-events-none shrink-0 text-[#5C5C57] dark:text-[#9B9B97] absolute top-1/2 -translate-y-1/2 transition-transform duration-150 ${
            fieldSize === 'sm' ? 'h-3.5 w-3.5 right-2' : 'h-4 w-4 right-3'
          } ${open ? 'rotate-180 text-[#2563EB] dark:text-[#60A5FA]' : ''}`}
        />
      </button>

      {open &&
        menuStyle &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            id={listboxId}
            role="listbox"
            style={{
              position: 'fixed',
              top: menuStyle.top,
              bottom: menuStyle.bottom,
              left: menuStyle.left,
              width: menuStyle.width,
              maxHeight: menuStyle.maxHeight,
            }}
            className="z-[120] overflow-y-auto rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#252525] p-1 shadow-lg shadow-black/10 dark:shadow-black/45"
          >
            {entries.map((entry, idx) => {
              if (entry.kind === 'group') {
                return (
                  <div
                    key={`grp-${idx}-${entry.label}`}
                    className="px-2.5 pt-2 pb-1 text-[11px] font-semibold text-[#5C5C57] dark:text-[#9B9B97]"
                  >
                    {entry.label}
                  </div>
                );
              }
              optionCursor += 1;
              const optIdx = optionCursor;
              const isSelected = entry.value === currentValue;
              const isActive = optIdx === activeIndex;
              return (
                <button
                  key={`opt-${optIdx}-${entry.value}`}
                  type="button"
                  role="option"
                  data-opt-index={optIdx}
                  aria-selected={isSelected}
                  disabled={entry.disabled}
                  onMouseEnter={() => {
                    if (!entry.disabled) setActiveIndex(optIdx);
                  }}
                  onClick={() => {
                    if (!entry.disabled) commitValue(entry.value);
                  }}
                  className={`w-full flex items-center justify-between gap-2 rounded-lg text-left transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
                    fieldSize === 'sm'
                      ? 'min-h-[34px] px-2.5 py-1.5 text-xs'
                      : 'min-h-[38px] px-2.5 py-2 text-sm'
                  } ${
                    isSelected
                      ? 'bg-[#2563EB]/10 text-[#2563EB] dark:text-[#60A5FA] font-semibold'
                      : isActive
                        ? 'bg-[#F7F7F5] dark:bg-[#2F2F2F] text-[#1F1F1F] dark:text-[#ECECEC]'
                        : 'text-[#1F1F1F] dark:text-[#ECECEC] hover:bg-[#F7F7F5] dark:hover:bg-[#2F2F2F]'
                  }`}
                >
                  <span className="truncate">{entry.label}</span>
                  {isSelected && (
                    <Check
                      aria-hidden="true"
                      className="h-3.5 w-3.5 shrink-0 text-[#2563EB] dark:text-[#60A5FA]"
                    />
                  )}
                </button>
              );
            })}
          </div>,
          document.body,
        )}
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
