import { Check } from "lucide-react";
import { cn } from "./cn";

/** Decorative hero scene: drifting clouds, floating cargo jet, bobbing crates and an example slip. */
export function HeroScene({ airOpen }: { airOpen: boolean }) {
  const steps = ["Declared", "Weighed", "Paid", "Box ID"];
  return (
    <div className="hero-sky relative isolate h-[380px] overflow-hidden rounded-[28px] border border-white/70 shadow-[var(--shadow-lift)] sm:h-[470px] lg:h-[540px]">
      {/* clouds */}
      <img
        src="/img/cloud.png"
        alt=""
        width={800}
        height={320}
        className="anim-drift pointer-events-none absolute left-0 top-[6%] w-[34%] opacity-80"
        style={{ "--dur": "70s", "--delay": "-12s" } as React.CSSProperties}
      />
      <img
        src="/img/cloud.png"
        alt=""
        width={800}
        height={320}
        className="anim-drift pointer-events-none absolute left-0 top-[34%] w-[24%] opacity-60"
        style={{ "--dur": "95s", "--delay": "-50s" } as React.CSSProperties}
      />
      <img
        src="/img/cloud.png"
        alt=""
        width={800}
        height={320}
        className="anim-drift pointer-events-none absolute left-0 top-[58%] w-[40%] opacity-70"
        style={{ "--dur": "120s", "--delay": "-30s" } as React.CSSProperties}
      />

      {/* plane */}
      <img
        src="/img/plane.svg"
        alt="Illustration of an MEG cargo jet in flight"
        width={640}
        height={240}
        fetchPriority="high"
        className="anim-float absolute left-[-4%] top-[8%] w-[92%] drop-shadow-[0_24px_24px_rgb(20_54_76/0.25)]"
        style={{ "--r": "-5deg" } as React.CSSProperties}
      />

      {/* crates */}
      <img
        src="/img/boxes.png"
        alt="Stack of MEG cargo boxes"
        width={920}
        height={780}
        className="anim-bob absolute -bottom-3 -right-3 w-[50%] max-w-[300px] sm:w-[46%] sm:max-w-[360px]"
      />

      {/* status chip */}
      <div className="absolute right-3 top-3 flex items-center gap-2 rounded-full bg-white/85 px-3 py-1.5 text-xs font-medium text-sea-deep shadow-sm backdrop-blur sm:right-4 sm:top-4">
        <span
          className={cn(
            "relative size-2 rounded-full",
            airOpen ? "pulse-dot bg-ok text-ok" : "bg-warn text-warn",
          )}
        />
        Air freight {airOpen ? "open" : "paused"}
      </div>

      {/* slip */}
      <div className="absolute bottom-3 left-3 w-[64%] max-w-[300px] rounded-2xl border border-line bg-card/95 p-3.5 shadow-[var(--shadow-lift)] backdrop-blur sm:bottom-5 sm:left-5 sm:w-[56%] sm:p-4">
        <div className="flex items-center justify-between gap-2">
          <p className="font-mono text-[11px] text-sea sm:text-xs">MEG-AIR-2026-000001</p>
          <span className="rounded bg-mango-soft px-1.5 py-0.5 text-[10px] font-medium text-mango-deep">
            Example
          </span>
        </div>
        <p className="mt-1 font-display text-lg leading-tight text-ink sm:text-xl">
          Lagos → Houston
        </p>
        <div className="relative mt-3">
          <div className="absolute left-2 right-2 top-[9px] h-0.5 bg-line" />
          <div
            className="absolute left-2 right-2 top-[9px] h-0.5 origin-left bg-sea"
            style={{ animation: "draw-line 2.6s 600ms cubic-bezier(0.22,1,0.36,1) both" }}
          />
          <ol className="relative flex justify-between">
            {steps.map((label, i) => (
              <li key={label} className="flex flex-col items-center gap-1">
                <span
                  className="anim-pop grid size-[19px] place-items-center rounded-full bg-sea text-card ring-2 ring-card"
                  style={{ animationDelay: `${700 + i * 600}ms` }}
                >
                  <Check className="size-3" strokeWidth={3} />
                </span>
                <span className="text-[10px] text-muted sm:text-[11px]">{label}</span>
              </li>
            ))}
          </ol>
        </div>
        <p className="mt-2.5 text-[10px] text-muted sm:text-[11px]">
          Illustrative reference. Not a live booking.
        </p>
      </div>
    </div>
  );
}

/** Animated Lagos → Houston route on a dotted globe panel. */
export function RouteMap() {
  const dots: [number, number, number][] = [];
  for (let x = 0; x < 30; x++) {
    for (let y = 0; y < 15; y++) {
      const cx = 15 + x * 20;
      const cy = 15 + y * 20;
      const d = Math.hypot(cx - 300, cy - 150) / 300;
      dots.push([cx, cy, Math.max(0, 1 - d * d)]);
    }
  }
  return (
    <svg
      viewBox="0 0 600 300"
      role="img"
      aria-label="Flight route from Lagos, Nigeria to Houston, United States"
      className="h-auto w-full"
    >
      <defs>
        <linearGradient id="routeBg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#14364c" />
          <stop offset="1" stopColor="#1e4d6b" />
        </linearGradient>
      </defs>
      <rect width="600" height="300" rx="24" fill="url(#routeBg)" />
      {dots.map(([cx, cy, o], i) =>
        o > 0.08 ? (
          <circle key={i} cx={cx} cy={cy} r="1.8" fill="#cfe3ee" opacity={0.08 + o * 0.35} />
        ) : null,
      )}
      <path
        d="M130 108 Q 300 -20 470 190"
        fill="none"
        stroke="#cfe3ee"
        strokeOpacity=".25"
        strokeWidth="2"
      />
      <path
        d="M130 108 Q 300 -20 470 190"
        fill="none"
        stroke="#e8963a"
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray="8 12"
        className="anim-dash"
      />
      {/* Houston */}
      <g>
        <circle cx="130" cy="108" r="14" fill="#e8963a" opacity=".25" className="anim-bob" />
        <circle cx="130" cy="108" r="6" fill="#fff" stroke="#e8963a" strokeWidth="3" />
        <text
          x="130"
          y="138"
          textAnchor="middle"
          fontSize="15"
          fontWeight="600"
          fill="#fff"
          fontFamily="Outfit, sans-serif"
        >
          Houston
        </text>
      </g>
      {/* Lagos */}
      <g>
        <circle cx="470" cy="190" r="14" fill="#e8963a" opacity=".25" className="anim-bob" />
        <circle cx="470" cy="190" r="6" fill="#fff" stroke="#e8963a" strokeWidth="3" />
        <text
          x="470"
          y="220"
          textAnchor="middle"
          fontSize="15"
          fontWeight="600"
          fill="#fff"
          fontFamily="Outfit, sans-serif"
        >
          Lagos
        </text>
      </g>
      {/* moving plane */}
      <g>
        <path
          d="M0 -12 L3 -3 L14 3 L14 6 L3 3 L2 11 L6 14 L6 16 L0 14.5 L-6 16 L-6 14 L-2 11 L-3 3 L-14 6 L-14 3 L-3 -3 Z"
          fill="#fff"
          transform="rotate(90)"
        />
        <animateMotion
          dur="7s"
          repeatCount="indefinite"
          rotate="auto"
          path="M470 190 Q 300 -20 130 108"
        />
      </g>
    </svg>
  );
}

const MARQUEE_ITEMS: { label: string; tone: "ok" | "warn" | "bad" }[] = [
  { label: "Ankara fabric", tone: "ok" },
  { label: "Laptops", tone: "warn" },
  { label: "Shoes", tone: "ok" },
  { label: "Stockfish", tone: "warn" },
  { label: "Books", tone: "ok" },
  { label: "Perfume", tone: "warn" },
  { label: "Wigs", tone: "ok" },
  { label: "Firearms", tone: "bad" },
  { label: "Handbags", tone: "ok" },
  { label: "Garri", tone: "warn" },
  { label: "Towels", tone: "ok" },
  { label: "Cash", tone: "bad" },
];
const TONE_CLASS = {
  ok: "bg-ok-bg text-ok",
  warn: "bg-warn-bg text-warn",
  bad: "bg-bad-bg text-bad",
};
const TONE_TEXT = { ok: "Accepted", warn: "Restricted", bad: "Prohibited" };

/** Ticker of common items with their screening result. */
export function ItemMarquee() {
  const row = (suffix: string, hidden?: boolean) => (
    <ul className="flex shrink-0 items-center gap-3 pr-3" aria-hidden={hidden} key={suffix}>
      {MARQUEE_ITEMS.map((item) => (
        <li
          key={item.label + suffix}
          className="flex items-center gap-2 rounded-full border border-line bg-card px-3.5 py-1.5 text-sm shadow-sm"
        >
          <span className="text-ink">{item.label}</span>
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-[11px] font-medium",
              TONE_CLASS[item.tone],
            )}
          >
            {TONE_TEXT[item.tone]}
          </span>
        </li>
      ))}
    </ul>
  );
  return (
    <div
      className="marquee relative overflow-hidden py-2 [mask-image:linear-gradient(90deg,transparent,#000_8%,#000_92%,transparent)]"
      aria-label="Examples of how common items are screened"
    >
      <div className="anim-marquee flex w-max">
        {row("a")}
        {row("b", true)}
      </div>
    </div>
  );
}
