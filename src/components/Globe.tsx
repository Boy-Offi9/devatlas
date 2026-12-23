import { useEffect, useRef, useState } from "react";
import { Globe as GlobeIcon, Locate } from "lucide-react";
import { createGlobe, type GlobeEngine, type RegionPoint } from "../globe/engine";

interface Props {
  regions: RegionPoint[];
  active: string | null;
  theme: string;
  onSelect: (region: string) => void;
}

export function Globe({ regions, active, theme, onSelect }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const engine = useRef<GlobeEngine | null>(null);
  const [focused, setFocused] = useState(false);
  const select = useRef(onSelect);
  select.current = onSelect;
  const pending = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    const e = createGlobe(canvas.current!, {
      onSelect: (n) => {
        e.peek(n);                       // swing to the region first — the list scrolls in after
        clearTimeout(pending.current);
        pending.current = setTimeout(() => select.current(n), 420);
      },
      onFocusChange: setFocused,
    });
    engine.current = e;
    return () => { clearTimeout(pending.current); e.destroy(); engine.current = null; };
  }, []);
  useEffect(() => engine.current?.setRegions(regions), [regions]);
  useEffect(() => engine.current?.setActive(active), [active]);
  useEffect(() => engine.current?.refreshColors(), [theme]);

  return (
    <div className="globe-wrap">
      <canvas ref={canvas} id="globe" role="img" aria-label="Interactive globe. Select Ghana to zoom in, then pick a region." />
      <button type="button" className="globe-ctl" onClick={() => (focused ? engine.current?.unfocus() : engine.current?.focus())}>
        {focused ? <GlobeIcon size={15} aria-hidden /> : <Locate size={15} aria-hidden />}
        {focused ? "back to world" : "zoom to Ghana"}
      </button>
    </div>
  );
}
