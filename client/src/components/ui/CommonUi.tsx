import React from 'react';
import { AlertTriangle, X } from 'lucide-react';

export function SkeletonCard({ className = '' }: { className?: string }) {
  return (
    <div className={`card-surface animate-pulse p-4 ${className}`}>
      <div className="h-3 w-24 rounded bg-[#E3E8E5]" />
      <div className="mt-3 h-7 w-20 rounded bg-[#E3E8E5]" />
      <div className="mt-2 h-3 w-32 rounded bg-[#F0F3F1]" />
    </div>
  );
}

export function TableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="card-surface overflow-hidden">
      <div className="border-b border-[#E3E8E5] bg-[#F7F8F7] px-4 py-3">
        <div className="h-4 w-48 animate-pulse rounded bg-[#E3E8E5]" />
      </div>
      <div className="divide-y divide-[#E3E8E5]">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="flex items-center gap-4 px-4 py-3.5">
            <div className="h-4 w-20 animate-pulse rounded bg-[#E3E8E5]" />
            <div className="h-4 flex-1 animate-pulse rounded bg-[#F0F3F1]" />
            <div className="h-4 w-28 animate-pulse rounded bg-[#E3E8E5]" />
            <div className="h-6 w-24 animate-pulse rounded-full bg-[#F0F3F1]" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="card-surface flex flex-col items-center justify-center px-6 py-12 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#0B3D2E]/8 text-[#0B3D2E]">
        <Icon className="h-6 w-6" />
      </div>
      <h3 className="mt-4 text-base font-semibold text-[#17231D]">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-[#718078]">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  danger = false,
  isPending = false,
  onCancel,
  onConfirm,
  children,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  isPending?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  children?: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#17231D]/50 p-4">
      <div className="w-full max-w-md rounded-xl border border-[#E3E8E5] bg-white p-5 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className={`flex h-9 w-9 items-center justify-center rounded-lg ${
                danger ? 'bg-red-50 text-red-600' : 'bg-[#0B3D2E]/10 text-[#0B3D2E]'
              }`}
            >
              <AlertTriangle className="h-5 w-5" />
            </div>
            <h3 className="text-base font-semibold text-[#17231D]">{title}</h3>
          </div>
          <button onClick={onCancel} className="rounded p-1 text-[#718078] hover:bg-[#F7F8F7]">
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="mt-3 text-sm text-[#718078]">{message}</p>
        {children && <div className="mt-3">{children}</div>}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onCancel} className="btn-secondary">
            Cancel
          </button>
          <button
            type="button"
            disabled={isPending}
            onClick={onConfirm}
            className={
              danger
                ? 'inline-flex items-center justify-center rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50'
                : 'btn-primary'
            }
          >
            {isPending ? 'Saving...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
