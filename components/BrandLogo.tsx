import Link from 'next/link';

export type BrandLogoProps = {
  variant?: 'full' | 'compact';
  theme?: 'dark' | 'light' | 'auto';
  size?: 'sm' | 'md' | 'lg';
  href?: string | null;
  className?: string;
};

const iconSizes = { sm: 26, md: 32, lg: 38 } as const;

export function BrandMark({ size = 32 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      style={{ flexShrink: 0, display: 'block' }}
    >
      <rect x="2" y="2" width="60" height="60" rx="15" fill="#F97316" />
      <rect x="2" y="2" width="60" height="60" rx="15" stroke="#101113" strokeOpacity="0.14" strokeWidth="2" />
      <rect x="13" y="24" width="5.5" height="16" rx="2.75" fill="#101113" />
      <rect x="22" y="15" width="5.5" height="34" rx="2.75" fill="#F5F5F4" />
      <rect x="31" y="21" width="5.5" height="22" rx="2.75" fill="#101113" />
      <path
        d="M47.8 16.5a8.5 8.5 0 0 0-8.6 11.4l-5.8 5.8a2.6 2.6 0 0 0 0 3.7l1.2 1.2a2.6 2.6 0 0 0 3.7 0l5.8-5.8a8.5 8.5 0 0 0 10.9-10.7l-4.4 4.4-3.7-.9-.9-3.7 4.4-4.4a8.5 8.5 0 0 0-2.6-1z"
        fill="#101113"
      />
    </svg>
  );
}

export default function BrandLogo({
  variant = 'full',
  theme = 'auto',
  size = 'md',
  href = '/',
  className = '',
}: BrandLogoProps) {
  const iconPx = iconSizes[size];
  const billColor = theme === 'dark' ? '#F5F5F4' : theme === 'light' ? '#171717' : 'currentColor';
  const bolColor = theme === 'dark' ? '#FB923C' : 'var(--os-accent, #EA580C)';

  const content = (
    <>
      <BrandMark size={iconPx} />
      {variant === 'full' && (
        <span className="bb-wordmark">
          <span style={{ color: billColor }}>Bill</span>
          <span style={{ color: bolColor }}>Bol</span>
        </span>
      )}
    </>
  );

  const classes = `brand-word bb-brand bb-brand-${size} ${variant === 'compact' ? 'bb-brand-compact' : ''} ${className}`.trim();

  if (href === null) {
    return (
      <span className={classes} aria-label="BillBol">
        {content}
      </span>
    );
  }

  return (
    <Link href={href} className={classes} aria-label="BillBol home">
      {content}
    </Link>
  );
}
