import { cn } from '@/lib/utils';

const ICON_SIZES = {
  sm: 'h-7 w-7',
  md: 'h-9 w-9',
  lg: 'h-11 w-11',
};

const TEXT_SIZES = {
  sm: 'text-base',
  md: 'text-lg',
  lg: 'text-xl',
};

/**
 * Reusable DevBrief brand mark:
 * - Renders the crisp inline "</>" rounded-square blue SVG icon (dir="ltr" so brackets never flip in RTL).
 * - Optionally renders the "[DevBrief]" wordmark with "[" / "]" / "Brief" in #0A84FF and "Dev" in foreground.
 */
export function BrandLogo({
  size = 'md',
  showWordmark = false,
  inverted = false,
  className = '',
  iconClassName = '',
}) {
  return (
    <span
      dir="ltr"
      className={cn('inline-flex shrink-0 items-center gap-2 select-none', className)}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 512 512"
        aria-hidden={showWordmark ? 'true' : undefined}
        aria-label={showWordmark ? undefined : 'DevBrief'}
        role={showWordmark ? undefined : 'img'}
        className={cn('shrink-0', ICON_SIZES[size] || ICON_SIZES.md, iconClassName)}
      >
        <rect width="512" height="512" rx="112" fill="#0A84FF" />
        <g
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="38"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <polyline points="172 198 100 256 172 314" />
          <line x1="282" y1="160" x2="230" y2="352" />
          <polyline points="340 198 412 256 340 314" />
        </g>
      </svg>

      {showWordmark && (
        <span
          className={cn(
            'font-display font-bold tracking-tight',
            TEXT_SIZES[size] || TEXT_SIZES.md,
          )}
        >
          <span className="text-[#0A84FF]">[</span>
          <span className={inverted ? 'text-white' : 'text-slate-900 dark:text-white'}>Dev</span>
          <span className="text-[#0A84FF]">Brief]</span>
        </span>
      )}
    </span>
  );
}
