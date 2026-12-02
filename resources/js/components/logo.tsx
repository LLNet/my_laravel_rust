// The LNL mark. Logo is the home page's: monoline letters that draw themselves in, a light that sweeps across them, and
// stacked copies behind that give it depth and shift with the pointer (see .lnl-* in app.css).

const LETTERS = ['M24 14 V106 H84', 'M116 106 V14 L196 106 V14', 'M228 14 V106 H288'];
const DEPTH = 7;

function Letters({ className }: { className: string }) {
    return (
        <g className={className}>
            {LETTERS.map((d, index) => (
                <path key={d} d={d} pathLength={1} style={{ '--letter': index } as React.CSSProperties} />
            ))}
        </g>
    );
}

export function Logo({ className }: { className?: string }) {
    return (
        <svg viewBox="0 0 312 120" role="img" aria-label="LNL" className={className}>
            <defs>
                <linearGradient id="lnl-face" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0" stopColor="#ffd2c2" />
                    <stop offset="0.45" stopColor="#ff6a3d" />
                    <stop offset="1" stopColor="#f53003" />
                </linearGradient>
                <linearGradient id="lnl-shine" gradientUnits="userSpaceOnUse" x1="-80" y1="0" x2="0" y2="0">
                    <stop offset="0" stopColor="#fff" stopOpacity="0" />
                    <stop offset="0.5" stopColor="#fff" stopOpacity="0.95" />
                    <stop offset="1" stopColor="#fff" stopOpacity="0" />
                    <animateTransform
                        attributeName="gradientTransform"
                        type="translate"
                        values="-40 0; 420 0; 420 0"
                        keyTimes="0; 0.55; 1"
                        dur="4.5s"
                        begin="1.8s"
                        repeatCount="indefinite"
                    />
                </linearGradient>
                <filter id="lnl-glow" x="-20%" y="-40%" width="140%" height="180%">
                    <feGaussianBlur stdDeviation="6" />
                </filter>
            </defs>

            {Array.from({ length: DEPTH }, (_, index) => DEPTH - index).map((layer) => (
                <g key={layer} className="lnl-depth" style={{ '--layer': layer } as React.CSSProperties}>
                    <Letters className="lnl-letters" />
                </g>
            ))}

            <g filter="url(#lnl-glow)" className="lnl-glow">
                <Letters className="lnl-letters" />
            </g>
            <Letters className="lnl-letters lnl-face" />
            <Letters className="lnl-letters lnl-shine" />
        </svg>
    );
}

/** The small, still mark in the site header. */
export function LogoMark({ className }: { className?: string }) {
    return (
        <svg viewBox="0 0 312 120" aria-hidden className={className}>
            <g fill="none" stroke="currentColor" strokeWidth={18} strokeLinecap="round" strokeLinejoin="round">
                {LETTERS.map((d) => (
                    <path key={d} d={d} />
                ))}
            </g>
        </svg>
    );
}
