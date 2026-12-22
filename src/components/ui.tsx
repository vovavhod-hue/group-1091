import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

export function BrandMark({ className = 'h-7 w-7' }: { className?: string }) {
  return (
    <div
      className={`flex shrink-0 items-center justify-center rounded-lg bg-[#171717] text-[#ededed] dark:bg-[#ededed] dark:text-[#141415] ${className}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" className="h-[60%] w-[60%]" fill="none">
        <rect x="4" y="4" width="12" height="16" rx="2.5" fill="currentColor" opacity="0.92" />
        <rect x="7" y="8" width="6" height="1.8" rx="0.9" fill="#2563eb" />
        <rect x="7" y="12" width="4.5" height="1.8" rx="0.9" fill="currentColor" opacity="0.35" />
        <rect x="18" y="6" width="2.2" height="12" rx="1.1" fill="#2563eb" />
      </svg>
    </div>
  );
}

export function Card({
  className = '',
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return <div className={`surface-card rounded-xl ${className}`}>{children}</div>;
}

export function Badge({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${className}`}
    >
      {children}
    </span>
  );
}

export function SectionHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:mb-6 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="break-words text-[22px] font-medium leading-tight tracking-[-0.015em] text-[#171717] sm:text-[28px] dark:text-[#ededed]">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-1 text-sm text-[#6b6b70] dark:text-[#85858b]">{subtitle}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 sm:shrink-0">{actions}</div>}
    </div>
  );
}

export function Modal({
  open,
  title,
  onClose,
  children,
  maxWidth = 'max-w-lg',
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className={`animate-fade-in pb-safe max-h-[90dvh] w-full ${maxWidth} overflow-y-auto overscroll-contain rounded-t-2xl border border-[#171717]/10 bg-white p-4 shadow-xl sm:rounded-2xl sm:p-6 sm:pb-6 dark:border-[#ededed]/10 dark:bg-[#19191b] dark:shadow-none`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="min-w-0 break-words text-base font-medium text-[#171717] dark:text-[#ededed]">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть"
            className="rounded-lg p-1.5 text-[#6b6b70] transition-colors hover:bg-[#f4f4f5] hover:text-[#171717] cursor-pointer dark:text-[#85858b] dark:hover:bg-[#232325] dark:hover:text-[#ededed]"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#171717]/14 bg-[#f4f4f5]/50 px-6 py-12 text-center dark:border-[#ededed]/14 dark:bg-[#19191b]/50">
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg border border-[#171717]/8 bg-white text-[#6b6b70] dark:border-[#ededed]/8 dark:bg-[#232325] dark:text-[#85858b]">
        {icon}
      </div>
      <h3 className="text-sm font-medium text-[#171717] dark:text-[#ededed]">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-[#6b6b70] dark:text-[#85858b]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export const inputClass =
  'w-full rounded-lg border border-[#171717]/12 bg-white px-3 py-2 text-[16px] sm:text-sm text-[#171717] placeholder:text-[#737373] outline-none transition-colors focus:border-[#2563eb] focus:ring-2 focus:ring-[#2563eb]/15 dark:border-[#ededed]/12 dark:bg-[#141415] dark:text-[#ededed] dark:placeholder:text-[#85858b] dark:focus:border-[#60a5fa] dark:focus:ring-[#60a5fa]/20';

export const btnPrimary =
  'inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-[#171717] px-4 text-sm font-medium text-white transition-[background-color,transform] duration-150 hover:bg-[#2c2c2e] active:scale-[0.98] disabled:opacity-50 cursor-pointer dark:bg-[#ededed] dark:text-[#141415] dark:hover:bg-white';

export const btnAccent =
  'inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-[#2563eb] px-4 text-sm font-medium text-white transition-[background-color,transform] duration-150 hover:bg-[#1d4ed8] active:scale-[0.98] disabled:opacity-50 cursor-pointer';

export const btnSecondary =
  'inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-[#171717]/12 bg-white px-3.5 text-sm font-medium text-[#171717] transition-[background-color,border-color,transform] duration-150 hover:bg-[#f4f4f5] active:scale-[0.98] disabled:opacity-50 cursor-pointer dark:border-[#ededed]/12 dark:bg-[#232325] dark:text-[#ededed] dark:hover:bg-[#2c2c2f]';

export const btnDanger =
  'inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-[#dc2626]/25 bg-[#dc2626]/8 px-3.5 text-sm font-medium text-[#b91c1c] transition-[background-color,transform] duration-150 hover:bg-[#dc2626]/14 active:scale-[0.98] cursor-pointer dark:border-[#e5484d]/30 dark:bg-[#e5484d]/12 dark:text-[#f87171] dark:hover:bg-[#e5484d]/20';
