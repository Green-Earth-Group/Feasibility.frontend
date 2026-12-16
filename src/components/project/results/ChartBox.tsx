"use client";

import { Chart, registerables, type ChartConfiguration } from "chart.js";
import { useEffect, useRef, type CSSProperties } from "react";

Chart.register(...registerables);

/**
 * A Chart.js canvas (the original loads chart.umd.js 4.4.1 from cdnjs; this app bundles the same version from npm).
 * Made once the view is in the page, destroyed with it.
 */
export function ChartBox({ config, label, height = 220, style, id }: { config: ChartConfiguration | null; label: string; height?: number; style?: CSSProperties; id?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!canvas.current || !config) return;
    const chart = new Chart(canvas.current, config);
    return () => chart.destroy();
  }, [config]);
  return (
    <div style={{ position: "relative", width: "100%", height, ...style }}>
      <canvas id={id} ref={canvas} role="img" aria-label={label} />
    </div>
  );
}

export const TICK = "#5a7a68";
export const GRID = "rgba(13,33,24,0.06)";
