import React from "react";

export function RichText({ text }) {
  const safe = String(text || "");
  const lines = safe.split("\n");
  return (
    <>
      {lines.map((line, li) => (
        <React.Fragment key={li}>
          {renderInline(line)}
          {li < lines.length - 1 && <br />}
        </React.Fragment>
      ))}
    </>
  );
}

function renderInline(line) {
  const parts = line.split(/(\*\*.*?\*\*|\*[^*]+?\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return <strong key={i}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return <em key={i}>{part.slice(1, -1)}</em>;
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
}

export function Mascot({ state = "idle" }) {
  return (
    <div className="mascot-wrap" data-state={state}>
      <div className="mascot-ring" />
      <div className="mascot-ring ring-2" />
      <svg className="mascot-svg" viewBox="0 0 220 220" aria-label="Buddy mascot">
        <defs>
          <linearGradient id="mBg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#6366f1" />
            <stop offset="100%" stopColor="#0ea5e9" />
          </linearGradient>
        </defs>
        <circle cx="110" cy="110" r="102" fill="url(#mBg)" opacity="0.12" />
        <g className="mascot-bob">
          <circle cx="110" cy="30" r="10" fill="#fbbf24" />
          <rect x="105" y="38" width="10" height="22" rx="5" fill="#c7d2fe" />
          <rect x="26" y="96" width="18" height="36" rx="9" fill="#60a5fa" />
          <rect x="176" y="96" width="18" height="36" rx="9" fill="#60a5fa" />
          <rect x="42" y="56" width="136" height="114" rx="44" fill="#ffffff" stroke="#c7d2fe" strokeWidth="4" />
          <rect x="60" y="78" width="100" height="56" rx="26" fill="#1e1b4b" />
          <circle cx="88" cy="106" r="10" fill="#38bdf8" />
          <circle cx="132" cy="106" r="10" fill="#38bdf8" />
          <circle cx="91" cy="102" r="3" fill="#fff" />
          <circle cx="135" cy="102" r="3" fill="#fff" />
          <circle cx="72" cy="144" r="7" fill="#fda4af" opacity="0.65" />
          <circle cx="148" cy="144" r="7" fill="#fda4af" opacity="0.65" />
          <path d="M94 146 Q110 160 126 146" fill="none" stroke="#4f46e5" strokeWidth="6" strokeLinecap="round" />
        </g>
      </svg>
    </div>
  );
}
