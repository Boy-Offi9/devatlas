interface Props { values: number[]; labels: [string, string]; ariaLabel: string }

/** Tiny dependency-free area chart in the theme’s accent colour. */
export function Sparkline({ values, labels, ariaLabel }: Props) {
  const W = 300, H = 76, pad = 4;
  const max = Math.max(...values), min = Math.min(...values);
  const x = (i: number) => pad + (i / Math.max(1, values.length - 1)) * (W - pad * 2);
  const y = (v: number) => H - pad - ((v - min) / Math.max(1, max - min)) * (H - pad * 2);
  const line = values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(" ");
  const area = `${line} L${x(values.length - 1).toFixed(1)} ${H} L${x(0).toFixed(1)} ${H} Z`;
  const last = values.length - 1;
  return (
    <figure className="spark">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={ariaLabel} preserveAspectRatio="none">
        <path d={area} className="spark-area" />
        <path d={line} className="spark-line" vectorEffect="non-scaling-stroke" />
      </svg>
      <span className="spark-dot" style={{ left: `${(x(last) / W) * 100}%`, top: `${(y(values[last]!) / H) * 100}%` }} aria-hidden />
      <figcaption><span>{labels[0]}</span><span>{labels[1]}</span></figcaption>
    </figure>
  );
}
