import React from 'react';

export const GitBranchIcon: React.FC<{ size?: number }> = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="5" cy="3.5" r="1.75" />
    <circle cx="5" cy="12.5" r="1.75" />
    <circle cx="11.5" cy="6" r="1.75" />
    <path d="M5 5.25v5.5M11.5 7.75c0 2.5-1.5 3.5-6.5 3.5" />
  </svg>
);

export const SwapIcon: React.FC<{ size?: number }> = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 5.5h10M10.5 3L13 5.5 10.5 8" />
    <path d="M13 10.5H3M5.5 8L3 10.5 5.5 13" />
  </svg>
);

export const RefreshIcon: React.FC<{ size?: number }> = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round">
    <path d="M13.5 8a5.5 5.5 0 1 1-1.35-3.6" />
    <path d="M13.5 2.75v2.75h-2.75" />
  </svg>
);

export const SplitViewIcon: React.FC<{ size?: number }> = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
    <rect x="2" y="2.5" width="12" height="11" rx="2" />
    <line x1="8" y1="2.5" x2="8" y2="13.5" />
  </svg>
);

export const UnifiedViewIcon: React.FC<{ size?: number }> = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
    <rect x="2" y="2.5" width="12" height="11" rx="2" />
    <line x1="4.5" y1="6" x2="11.5" y2="6" />
    <line x1="4.5" y1="8.5" x2="10" y2="8.5" />
    <line x1="4.5" y1="11" x2="8.5" y2="11" />
  </svg>
);

export const SidebarIcon: React.FC<{ size?: number }> = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
    <rect x="2" y="2.5" width="12" height="11" rx="2" />
    <line x1="6" y1="2.5" x2="6" y2="13.5" />
  </svg>
);

export const FolderIcon: React.FC<{ size?: number }> = ({ size = 13 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round">
    <path d="M2 4.5a1.5 1.5 0 0 1 1.5-1.5h2.7l1.3 1.5h5A1.5 1.5 0 0 1 14 6v5.5a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 11.5v-7z" />
  </svg>
);

export const FileIcon: React.FC<{ size?: number }> = ({ size = 13 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 2.5h5.2L12.5 5.8V13a1 1 0 0 1-1 1h-7.5a1 1 0 0 1-1-1V3.5a1 1 0 0 1 1-1z" />
    <path d="M9 2.5V6h3.5" />
  </svg>
);

export const ChevronIcon: React.FC<{ direction?: 'right' | 'down' | 'up'; size?: number }> = ({
  direction = 'down',
  size = 12,
}) => {
  const rot = direction === 'right' ? -90 : direction === 'up' ? 180 : 0;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ transform: `rotate(${rot}deg)`, transition: 'transform 120ms ease' }}
    >
      <path d="M4.5 6.25L8 9.75l3.5-3.5" />
    </svg>
  );
};

export const FilterIcon: React.FC<{ size?: number }> = ({ size = 13 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
    <line x1="2.5" y1="4.5" x2="13.5" y2="4.5" />
    <line x1="4.5" y1="8" x2="11.5" y2="8" />
    <line x1="6.5" y1="11.5" x2="9.5" y2="11.5" />
  </svg>
);

export const FoldIcon: React.FC<{ size?: number }> = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
    <path d="M5 4.5L8 7.2 11 4.5" />
    <path d="M5 11.5L8 8.8 11 11.5" />
    <line x1="2.5" y1="8" x2="13.5" y2="8" strokeDasharray="1.5 1.5" />
  </svg>
);

export const WrapIcon: React.FC<{ size?: number }> = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
    <path d="M2.5 4.5h11" />
    <path d="M2.5 8h8.5a2 2 0 1 1 0 4H8.5" />
    <path d="M10 10.5L8.2 12l1.8 1.5" />
  </svg>
);

export const WhitespaceIcon: React.FC<{ size?: number }> = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 10.5v1.5h10v-1.5" />
    <circle cx="8" cy="7" r="1.2" fill="currentColor" stroke="none" />
  </svg>
);

export const OpenExternalIcon: React.FC<{ size?: number }> = ({ size = 13 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9.5 2.5h4v4" />
    <path d="M13.5 2.5L7.5 8.5" />
    <path d="M12 9.5v3a1 1 0 0 1-1 1H3.5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h3" />
  </svg>
);

export const CommitsIcon: React.FC<{ size?: number }> = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="8" cy="8" r="2.5" />
    <line x1="2" y1="8" x2="5.5" y2="8" />
    <line x1="10.5" y1="8" x2="14" y2="8" />
  </svg>
);

export const TreeToggleIcon: React.FC<{ size?: number }> = ({ size = 13 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
    <line x1="3" y1="4" x2="13" y2="4" />
    <line x1="6" y1="8" x2="13" y2="8" />
    <line x1="6" y1="12" x2="13" y2="12" />
  </svg>
);

export const CompactDiffIcon: React.FC<{ size?: number }> = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
    <rect x="2" y="2.5" width="12" height="4.2" rx="1.2" />
    <rect x="2" y="9.3" width="12" height="4.2" rx="1.2" />
    <line x1="4.5" y1="4.6" x2="8.5" y2="4.6" />
    <line x1="4.5" y1="11.4" x2="10.5" y2="11.4" />
  </svg>
);

export const CopyIcon: React.FC<{ size?: number }> = ({ size = 13 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round">
    <rect x="5.5" y="5.5" width="8" height="8" rx="1.5" />
    <path d="M10.5 5.5V3.5a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2" />
  </svg>
);
