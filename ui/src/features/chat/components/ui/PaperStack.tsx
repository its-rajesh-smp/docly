export function PaperStack() {
  return (
    <svg aria-hidden="true" viewBox="0 0 180 130" className="w-44">
      <defs>
        <linearGradient id="paper" x2="0.4" y2="1">
          <stop stopColor="#ad94ff" />
          <stop offset="1" stopColor="#6242df" />
        </linearGradient>
      </defs>
      <ellipse cx="91" cy="118" rx="48" ry="5" fill="#f1eeff" />
      <rect
        x="46"
        y="24"
        width="68"
        height="84"
        rx="12"
        fill="#e4dcff"
        transform="rotate(-16 80 66)"
      />
      <rect
        x="62"
        y="15"
        width="68"
        height="88"
        rx="12"
        fill="#c7b8ff"
        transform="rotate(-5 96 59)"
      />
      <g transform="rotate(10 100 70)">
        <path
          fill="url(#paper)"
          d="M78 24h37l21 21v54q0 13-13 13H78q-13 0-13-13V37q0-13 13-13"
        />
        <path fill="#ddd4ff" d="M115 24v12q0 9 9 9h12Z" />
        <path
          stroke="white"
          strokeWidth="4"
          strokeLinecap="round"
          fill="none"
          d="M87 65v5m26-5v5M93 79q7 8 14 0"
        />
      </g>
      <path
        fill="#8057ef"
        d="M35 10q2 14 14 15-12 2-14 15-2-13-14-15 12-1 14-15M153 75q1 10 11 11-10 1-11 11-1-10-11-11 10-1 11-11"
      />
      <circle cx="24" cy="72" r="3" fill="#c0aaff" />
    </svg>
  )
}
