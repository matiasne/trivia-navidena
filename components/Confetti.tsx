// "Aleatorio" determinístico para que el servidor y el cliente rendericen lo mismo.
const COLORS = ["#f5c542", "#e5e7eb", "#f472b6", "#a78bfa", "#fde68a"];
const PIECES = Array.from({ length: 40 }, (_, i) => {
  const r = (n: number) => ((Math.sin(i * 9301 + n * 49297) + 1) / 2) % 1;
  return {
    left: `${r(1) * 100}%`,
    size: `${0.35 + r(2) * 0.5}rem`,
    duration: `${8 + r(3) * 12}s`,
    delay: `-${r(4) * 20}s`,
    opacity: 0.35 + r(5) * 0.5,
    drift: `${(r(6) - 0.5) * 140}px`,
    color: COLORS[i % COLORS.length],
    sparkle: i % 4 === 0,
  };
});

export function Confetti() {
  return (
    <div aria-hidden>
      {PIECES.map((p, i) => (
        <span
          key={i}
          className="confetti"
          style={
            {
              left: p.left,
              animationDuration: p.duration,
              animationDelay: p.delay,
              opacity: p.opacity,
              color: p.color,
              "--drift": p.drift,
              ...(p.sparkle
                ? { fontSize: `calc(${p.size} * 2)` }
                : { width: p.size, height: `calc(${p.size} * 0.45)`, background: p.color }),
            } as unknown as React.CSSProperties
          }
        >
          {p.sparkle ? "✦" : null}
        </span>
      ))}
    </div>
  );
}
