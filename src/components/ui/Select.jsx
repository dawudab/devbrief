import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

export function Select({ className, wrapperClassName, children, ...props }) {
  return (
    <div className={cn('relative w-full', wrapperClassName)}>
      <select
        className={cn(
          'w-full appearance-none rounded-xl border-0 bg-slate-50 py-2.5 pe-10 ps-3.5 text-sm font-medium text-slate-900 ring-1 ring-inset ring-slate-200 transition focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-slate-800/80 dark:text-slate-100 dark:ring-slate-700 dark:focus:bg-slate-800',
          className,
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 end-3 my-auto h-4 w-4 text-slate-500 dark:text-slate-400"
      />
    </div>
  );
}
