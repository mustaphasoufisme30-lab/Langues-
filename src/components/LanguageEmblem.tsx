import type { LanguageCode } from '../types';

interface LanguageEmblemProps {
  code: LanguageCode;
  size?: 'sm' | 'md' | 'lg';
}

const SIZE_CLASSES = {
  sm: 'w-8 h-6 rounded-md',
  md: 'w-10 h-7 rounded-lg',
  lg: 'w-12 h-9 rounded-lg',
};

export function LanguageEmblem({ code, size = 'md' }: LanguageEmblemProps) {
  const dims = SIZE_CLASSES[size];

  if (code === 'fr') {
    return (
      <svg
        viewBox="0 0 36 24"
        className={`${dims} shrink-0 overflow-hidden ring-1 ring-black/10 dark:ring-white/15`}
        aria-hidden="true"
      >
        <rect x="0" y="0" width="12" height="24" fill="#1D4ED8" />
        <rect x="12" y="0" width="12" height="24" fill="#FFFFFF" />
        <rect x="24" y="0" width="12" height="24" fill="#DC2626" />
      </svg>
    );
  }

  if (code === 'en') {
    return (
      <svg
        viewBox="0 0 36 24"
        className={`${dims} shrink-0 overflow-hidden ring-1 ring-black/10 dark:ring-white/15`}
        aria-hidden="true"
      >
        <rect width="36" height="24" fill="#1E3A8A" />
        <path d="M0 0L36 24M36 0L0 24" stroke="#FFFFFF" strokeWidth="5" />
        <path d="M0 0L36 24M36 0L0 24" stroke="#DC2626" strokeWidth="2.4" />
        <path d="M18 0V24M0 12H36" stroke="#FFFFFF" strokeWidth="7" />
        <path d="M18 0V24M0 12H36" stroke="#DC2626" strokeWidth="4" />
      </svg>
    );
  }

  if (code === 'es') {
    return (
      <svg
        viewBox="0 0 36 24"
        className={`${dims} shrink-0 overflow-hidden ring-1 ring-black/10 dark:ring-white/15`}
        aria-hidden="true"
      >
        <rect x="0" y="0" width="36" height="6" fill="#C81E1E" />
        <rect x="0" y="6" width="36" height="12" fill="#FBBF24" />
        <rect x="0" y="18" width="36" height="6" fill="#C81E1E" />
      </svg>
    );
  }

  // de
  return (
    <svg
      viewBox="0 0 36 24"
      className={`${dims} shrink-0 overflow-hidden ring-1 ring-black/10 dark:ring-white/15`}
      aria-hidden="true"
    >
      <rect x="0" y="0" width="36" height="8" fill="#111827" />
      <rect x="0" y="8" width="36" height="8" fill="#DC2626" />
      <rect x="0" y="16" width="36" height="8" fill="#F59E0B" />
    </svg>
  );
}
