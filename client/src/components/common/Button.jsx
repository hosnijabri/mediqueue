// ── Reusable Button Component ──────────────────────────────────────────────
// Supports: variant (primary, secondary, outline, ghost, danger)
//           size (sm, md, lg)
//           loading state (shows spinner)
//           disabled state
//           icon support

import clsx from 'clsx';
import { Loader2 } from 'lucide-react';

const variants = {
  primary:   'bg-teal-600 hover:bg-teal-700 text-white shadow-sm',
  secondary: 'bg-sky-500 hover:bg-sky-600 text-white shadow-sm',
  outline:   'border-2 border-teal-600 text-teal-600 hover:bg-teal-50',
  ghost:     'text-teal-600 hover:bg-teal-50',
  danger:    'bg-red-600 hover:bg-red-700 text-white shadow-sm',
  white:     'bg-white hover:bg-gray-50 text-teal-700 shadow-sm',
};

const sizes = {
  sm: 'px-3 py-1.5 text-sm rounded-lg',
  md: 'px-5 py-2.5 text-sm rounded-lg',
  lg: 'px-6 py-3 text-base rounded-xl',
};

export default function Button({
  children,
  variant  = 'primary',
  size     = 'md',
  loading  = false,
  disabled = false,
  icon,
  className,
  ...props
}) {
  return (
    <button
      disabled={disabled || loading}
      className={clsx(
        'inline-flex items-center justify-center gap-2 font-semibold',
        'transition-all duration-200 focus:outline-none focus:ring-2',
        'focus:ring-teal-500 focus:ring-offset-2',
        'disabled:opacity-60 disabled:cursor-not-allowed',
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    >
      {loading && <Loader2 className="w-4 h-4 animate-spin" />}
      {!loading && icon}
      {children}
    </button>
  );
}
