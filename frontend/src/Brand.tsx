/** Logo mark: an app-icon squircle holding a miniature of the signature radar, with its own slow sweep. */
export function RadarMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden className="shrink-0">
      <defs>
        <linearGradient id="rm-bg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2c2c30" />
          <stop offset="1" stopColor="#0b0b0d" />
        </linearGradient>
        <linearGradient id="rm-sweep" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#4aa3ff" stopOpacity="0.95" />
          <stop offset="1" stopColor="#0071e3" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="8.5" fill="url(#rm-bg)" />
      <circle cx="16" cy="16" r="10.5" fill="none" stroke="#fff" strokeOpacity="0.22" />
      <circle cx="16" cy="16" r="6" fill="none" stroke="#fff" strokeOpacity="0.16" />
      <g className="logo-sweep">
        <path d="M16 16 L16 5.5 A10.5 10.5 0 0 1 25.1 10.75 Z" fill="url(#rm-sweep)" opacity="0.6" />
        <line x1="16" y1="16" x2="16" y2="5.5" stroke="#7cc0ff" strokeWidth="1.3" strokeLinecap="round" />
      </g>
      <circle cx="20.5" cy="19.5" r="1.9" fill="#ff4f78" />
      <circle cx="11" cy="12.5" r="1.4" fill="#ffb21f" />
      <circle cx="16" cy="16" r="1.3" fill="#fff" />
    </svg>
  )
}
