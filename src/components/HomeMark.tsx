export default function HomeMark({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <rect width="24" height="24" rx="6" fill="var(--accent, #3a6b52)" />
      <path d="M5 12 12 6l7 6v6.5a.5.5 0 0 1-.5.5H5.5a.5.5 0 0 1-.5-.5z" fill="#fff" />
      <path
        d="m9 15 2 2 4-4"
        stroke="var(--accent, #3a6b52)"
        strokeWidth="1.8"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
