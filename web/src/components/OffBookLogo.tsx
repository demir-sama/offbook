import { useId } from "react";

/** Original OffBook mark: a split ledger. Left leaf is the borrower's open book (ivory),
 *  right leaf is offset and sealed by a warm gold redaction bar (the off-book record). */
export function OffBookMark({ size = 36, className }: { size?: number; className?: string }) {
  const uid = useId().replace(/:/g, "");
  const bgId = `ob-bg-${uid}`;
  const goldId = `ob-gold-${uid}`;
  const rimId = `ob-rim-${uid}`;

  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={bgId} x1="0" y1="0" x2="48" y2="48" gradientUnits="userSpaceOnUse">
          <stop stopColor="#1a212b" />
          <stop offset="1" stopColor="#07090d" />
        </linearGradient>
        <linearGradient id={goldId} x1="24" y1="14" x2="44" y2="34" gradientUnits="userSpaceOnUse">
          <stop stopColor="#ffd666" />
          <stop offset="1" stopColor="#e0a020" />
        </linearGradient>
        <linearGradient id={rimId} x1="0" y1="0" x2="0" y2="48" gradientUnits="userSpaceOnUse">
          <stop stopColor="#ffffff" stopOpacity="0.35" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0.04" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="46" height="46" rx="13" fill={`url(#${bgId})`} stroke={`url(#${rimId})`} strokeWidth="1.2" />
      {/* left leaf: open ledger */}
      <path d="M23 12.5 9.5 15.2v20.1L23 32.6V12.5Z" fill="#eef2f5" fillOpacity="0.92" />
      <path d="M13.5 20.2 19.5 19M13.5 24.4l6-1.2M13.5 28.6l6-1.2" stroke="#0a0e13" strokeOpacity="0.55" strokeWidth="1.4" strokeLinecap="round" />
      {/* right leaf: offset, encrypted */}
      <path d="M25.5 15.2 39 12.5v20.1l-13.5 2.7V15.2Z" fill="#3ee0a1" fillOpacity="0.16" stroke="#3ee0a1" strokeOpacity="0.75" strokeWidth="1.3" strokeLinejoin="round" />
      {/* gold redaction bar across the right leaf */}
      <rect x="27.5" y="21.2" width="9.5" height="4.2" rx="1.2" fill={`url(#${goldId})`} transform="rotate(-5.4 32 23)" />
      <path d="M28.4 29.2 36 27.7" stroke="#f3ba2f" strokeOpacity="0.7" strokeWidth="1.4" strokeLinecap="round" />
      {/* spine */}
      <path d="M24.2 12.2v21" stroke="#ffffff" strokeOpacity="0.35" strokeWidth="1" />
    </svg>
  );
}

export function OffBookWordmark() {
  return (
    <span className="display text-[19px] font-semibold leading-none tracking-[-0.03em] text-fg">
      Off<span className="text-gold">Book</span>
    </span>
  );
}
