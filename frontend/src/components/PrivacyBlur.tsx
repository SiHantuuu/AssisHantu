import type { ReactNode } from 'react';
import { useUIStore } from '@/stores/uiStore';

interface PrivacyBlurProps {
  children: ReactNode;
  className?: string;
}

export function PrivacyBlur({ children, className = '' }: PrivacyBlurProps) {
  const privacyBlur = useUIStore((s) => s.privacyBlur);
  return (
    <span
      className={`inline-block transition-[filter,opacity] duration-200 ${
        privacyBlur
          ? 'blur-[9px] opacity-30 dark:opacity-25 select-none pointer-events-none'
          : ''
      } ${className}`}
    >
      {children}
    </span>
  );
}
