const paths = {
  notice: 'M4 8h5l11-5v16L9 14H4a2 2 0 0 1-2-2v-2a2 2 0 0 1 2-2ZM9 8v6M5 14l2 7h4l-2-7',
  star: 'M12 2l3 6.5 7 1-5 5 1.2 7L12 18l-6.2 3.5 1.2-7-5-5 7-1Z',
  field: 'M2 9Q12-3 22 9L12 22ZM6.5 14.5 12 9l5.5 5.5M12 15v.5',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  out: 'M14 4h6v6m0-6L10 14M10 5H4v15h15v-6',
  close: 'M6 6l12 12M6 18 18 6',
  clock: 'M12 3a9 9 0 1 1 0 18 9 9 0 1 1 0-18Zm0 4v5l3 2',
  edit: 'M4 16 16 4a2.8 2.8 0 0 1 4 4L8 20l-5 1ZM14 6l4 4',
  user: 'M12 3a4 4 0 1 1 0 8 4 4 0 1 1 0-8ZM4 21a8 7 0 0 1 16 0',
  help: 'M12 3a9 9 0 1 1 0 18 9 9 0 1 1 0-18Zm-3 6a3 3 0 1 1 5 2c-1.5 1-2 1.5-2 3m0 3h.01',
  logout: 'M10 4H4v16h6M9 12h12m-5-5 5 5-5 5',
  check: 'M4 12l5 5L20 6',
  refresh: 'M20 5v6h-6M20 11a8 8 0 1 0-2 7',
}
export function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  )
}
function Tower({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M-5 155 -2 0H2L5 155" fill="#152f5c" />
      <rect x="-21" width="42" height="23" rx="2" fill="#122f61" />
      {Array.from({ length: 15 }, (_, i) => (
        <circle key={i} cx={(i % 5) * 8 - 16} cy={5 + Math.floor(i / 5) * 6.5} r="2.4" fill="#fff8c4" />
      ))}
    </g>
  )
}
export function Park() {
  return (
    <svg className="park" aria-hidden="true" viewBox="0 0 700 220" preserveAspectRatio="xMidYMax slice" fill="none">
      <defs>
        <linearGradient id="sky" x2="0" y2="1">
          <stop stopColor="#3387dd" />
          <stop offset=".53" stopColor="#ffb88a" />
          <stop offset=".78" stopColor="#ffd788" />
        </linearGradient>
        <linearGradient id="fade">
          <stop stopColor="#123e94" />
          <stop offset=".18" stopColor="#123e94" stopOpacity=".92" />
          <stop offset=".48" stopColor="#123e94" stopOpacity="0" />
        </linearGradient>
        <pattern
          id="grass"
          patternUnits="userSpaceOnUse"
          width="57"
          height="80"
          patternTransform="skewX(-43)"
        >
          <rect width="28" height="80" fill="#98c570" opacity=".45" />
        </pattern>
      </defs>
      <path fill="url(#sky)" d="M0 0h700v220H0z" />
      <circle cx="486" cy="111" r="47" fill="#fff1bf" />
      <path
        fill="#ffe1b3"
        opacity=".72"
        d="M320 85h140l-48-5-13-7-13 2-19-7-20 12ZM498 52h156l-60-4-19-8-15 2-25 7ZM439 107h162l-49-5-13-6-25 3-11 5Z"
      />
      <path fill="#476396" d="M80 147 250 105l90 23 79-18 70 23 94-18 117 16v44H80Z" />
      {Array.from({ length: 67 }, (_, i) => (
        <path
          key={i}
          transform={`translate(${130 + i * 9} 153) scale(1 ${0.55 + Math.sin(i * 4) * 0.24 + (i % 7) / 12})`}
          d="M-15 0-6-18h-5l7-13h-4L0-48l8 17H4l7 13H6L15 0Z"
          fill={i % 3 ? '#234875' : '#193766'}
        />
      ))}
      <Tower x={243} y={48} />
      <Tower x={658} y={26} />
      <Tower x={552} y={87} />
      <g transform="translate(312 89)">
        <path d="M10 0v70m78-70v70M49 0v-35" stroke="#0e2851" strokeWidth="3" />
        <path d="M50-35q8-5 17-1t15-1v16q-8 4-16 0t-16 1Z" fill="#ef4247" />
        <rect width="98" height="52" rx="3" fill="#102849" stroke="#48709a" strokeWidth="3" />
        <text
          x="49"
          y="15"
          textAnchor="middle"
          fontSize="11"
          letterSpacing="2"
          fontWeight="900"
          fill="white"
        >
          HMBA
        </text>
        <path d="M4 21h90M49 21v28" stroke="#42638b" />
        <text x="25" y="44" fill="#ffd37b" textAnchor="middle" fontFamily="monospace" fontSize="23">
          03
        </text>
        <text x="73" y="44" fill="#ffd37b" textAnchor="middle" fontFamily="monospace" fontSize="23">
          01
        </text>
      </g>
      <path fill="#113259" stroke="#f3c357" strokeWidth="3" d="M110 165Q434 122 730 155v49H110Z" />
      <path fill="#4c976f" d="M100 186Q425 140 700 169v51H100Z" />
      <path fill="url(#grass)" d="M100 186Q425 140 700 169v51H100Z" />
      <path fill="#d3905e" d="M302 220q135-90 270 0Z" />
      <path d="m342 220 95-30 95 30" fill="#599664" />
      <path d="m245 170 157 50m62 0 167-58" stroke="#ffefd3" strokeWidth="2" />
      <ellipse cx="437" cy="210" rx="22" ry="5" fill="#e9a56c" />
      <path d="M431 210h12m-12-20h12" stroke="#fff5cb" strokeWidth="3" />
      <path fill="url(#fade)" d="M0 0h700v220H0z" />
    </svg>
  )
}
