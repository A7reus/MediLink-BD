"use client";

import { useId, useState, type KeyboardEvent, type PointerEvent } from "react";
import { useLocale } from "@/i18n";

/**
 * Lightweight SVG charts for the staff portal (no chart library). Each chart is `role="img"`
 * with an aria-label summary; screens pair it with a visible legend and a sr-only data table.
 */
const AXIS = "var(--ml-text-secondary)";
const GRID = "var(--ml-border-staff)";
/** Value changes (range switch, new data) glide; first paint and reduced motion are static. */
const DATA_TRANSITION_RECT = {
  transition: "y var(--ml-dur-data) var(--ml-ease-out), height var(--ml-dur-data) var(--ml-ease-out)",
};
const DATA_TRANSITION_PATH = { transition: "d var(--ml-dur-data) var(--ml-ease-out)" };

export function BarChart({
  values,
  labels,
  max,
  ticks,
  formatTick,
  highlightLast = true,
  valueLabel,
  label,
  height = 180,
  showValues = false,
  width = 400,
}: {
  values: number[];
  labels: string[];
  max: number;
  ticks: number[];
  formatTick: (v: number) => string;
  highlightLast?: boolean;
  /** Label printed above the last (highlighted) bar. */
  valueLabel?: string;
  label: string;
  height?: number;
  showValues?: boolean;
  width?: number;
}) {
  const W = width;
  const left = 36;
  const top = 14;
  const bottom = 22;
  const plotH = height - top - bottom;
  const plotW = W - left - 4;
  const slot = plotW / values.length;
  const barW = Math.min(30, slot * 0.56);
  const y = (v: number) => top + plotH - (v / max) * plotH;
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${W} ${height}`}
      className="block h-auto w-full"
      preserveAspectRatio="xMidYMid meet"
    >
      {ticks.map((tk) => (
        <g key={tk}>
          <line x1={left} x2={W} y1={y(tk)} y2={y(tk)} stroke={GRID} strokeWidth={1} />
          <text x={left - 8} y={y(tk) + 4} textAnchor="end" fontSize={11} fill={AXIS}>
            {formatTick(tk)}
          </text>
        </g>
      ))}
      {values.map((v, i) => {
        const last = highlightLast && i === values.length - 1;
        const x = left + slot * i + (slot - barW) / 2;
        return (
          <g key={labels[i]}>
            <rect
              x={x}
              y={y(Math.min(v, max))}
              width={barW}
              height={Math.max(0, top + plotH - y(Math.min(v, max)))}
              fill={last ? "var(--ml-bg-brand)" : "var(--ml-teal-100)"}
              style={DATA_TRANSITION_RECT}
            />
            {(showValues || (last && valueLabel)) && (
              <text
                x={x + barW / 2}
                y={y(Math.min(v, max)) - 5}
                textAnchor="middle"
                fontSize={11}
                fill="var(--ml-text-primary)"
              >
                {last && valueLabel ? valueLabel : String(v)}
              </text>
            )}
            <text
              x={x + barW / 2}
              y={height - 6}
              textAnchor="middle"
              fontSize={11}
              fill={last ? "var(--ml-text-primary)" : AXIS}
            >
              {labels[i]}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/**
 * Daily line chart: actual (solid brand), comparison (dashed grey) and a simulated forecast
 * (dashed brand on a shaded band labelled "Simulated forecast").
 */
export function LineChart({
  actual,
  previous,
  forecast,
  max,
  ticks,
  formatTick,
  xLabels,
  forecastLabel,
  label,
  tooltip,
}: {
  /** Point tooltip for pointer and keyboard (← → Home End on the focused chart). */
  tooltip?: { pointLabel: (i: number) => string; formatValue: (v: number) => string; hint: string };
  actual: number[];
  previous: number[];
  forecast: number[];
  max: number;
  ticks: number[];
  formatTick: (v: number) => string;
  /** [index, text] pairs along the combined actual + forecast axis. */
  xLabels: Array<[number, string]>;
  forecastLabel: string;
  label: string;
}) {
  const locale = useLocale();
  const W = 720;
  const H = 210;
  const left = 40;
  const right = 8;
  const top = 10;
  const bottom = 24;
  const n = actual.length + forecast.length;
  const plotW = W - left - right;
  const plotH = H - top - bottom;
  const x = (i: number) => left + (i / Math.max(1, n - 1)) * plotW;
  const y = (v: number) => top + plotH - (Math.min(v, max) / max) * plotH;
  const path = (vals: number[], offset = 0) =>
    vals.map((v, i) => `${i ? "L" : "M"}${x(i + offset).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const todayX = x(actual.length - 1);
  const tipId = useId();
  const [active, setActive] = useState<number | null>(null);
  const svg = (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${W} ${H}`}
      className="block h-auto w-full"
      lang={locale}
    >
      <rect x={todayX} y={top} width={W - right - todayX} height={plotH} fill="var(--ml-bg-muted)" />
      {ticks.map((tk) => (
        <g key={tk}>
          <line x1={left} x2={W - right} y1={y(tk)} y2={y(tk)} stroke={GRID} />
          <text x={left - 8} y={y(tk) + 4} textAnchor="end" fontSize={11} fill={AXIS}>
            {formatTick(tk)}
          </text>
        </g>
      ))}
      <line x1={todayX} x2={todayX} y1={top} y2={top + plotH} stroke="var(--ml-ink-400)" />
      <path
        d={path(previous)}
        fill="none"
        stroke="var(--ml-ink-300)"
        strokeWidth={1.5}
        strokeDasharray="5 3"
      />
      <path
        d={path(actual)}
        fill="none"
        stroke="var(--ml-bg-brand)"
        strokeWidth={2}
        style={DATA_TRANSITION_PATH}
      />
      <path
        d={path([actual[actual.length - 1], ...forecast], actual.length - 1)}
        fill="none"
        stroke="var(--ml-bg-brand)"
        strokeWidth={2}
        strokeDasharray="6 4"
      />
      <g>
        <rect
          x={(todayX + W - right) / 2 - 62}
          y={top + plotH - 28}
          width={124}
          height={20}
          rx={3}
          fill="var(--ml-bg-base)"
        />
        <text x={(todayX + W - right) / 2} y={top + plotH - 14} textAnchor="middle" fontSize={11} fill={AXIS}>
          {forecastLabel}
        </text>
      </g>
      {xLabels.map(([i, text]) => (
        <text
          key={`${i}-${text}`}
          x={x(i)}
          y={H - 6}
          textAnchor="middle"
          fontSize={11}
          fill={i === actual.length - 1 ? "var(--ml-text-primary)" : AXIS}
        >
          {text}
        </text>
      ))}
      {active !== null && (
        <g aria-hidden data-testid="chart-cursor">
          <line x1={x(active)} x2={x(active)} y1={top} y2={top + plotH} stroke="var(--ml-border-focus)" />
          <circle
            cx={x(active)}
            cy={y(actual[active])}
            r={4}
            fill="var(--ml-bg-base)"
            stroke="var(--ml-bg-brand)"
            strokeWidth={2}
          />
        </g>
      )}
    </svg>
  );
  if (!tooltip) return svg;
  const last = actual.length - 1;
  const clamp = (i: number) => Math.max(0, Math.min(last, i));
  const onKey = (e: KeyboardEvent) => {
    const cur = active ?? last;
    const next =
      e.key === "ArrowLeft"
        ? cur - 1
        : e.key === "ArrowRight"
          ? cur + 1
          : e.key === "Home"
            ? 0
            : e.key === "End"
              ? last
              : null;
    if (next === null) return;
    e.preventDefault();
    setActive(clamp(next));
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const vx = ((e.clientX - r.left) / r.width) * W;
    setActive(clamp(Math.round(((vx - left) / plotW) * Math.max(1, n - 1))));
  };
  const text = active === null ? "" : `${tooltip.pointLabel(active)}: ${tooltip.formatValue(actual[active])}`;
  const pct = active === null ? 0 : (x(active) / W) * 100;
  return (
    <div
      className="focus-visible:shadow-ml-focus relative rounded-(--ml-radius-sm) outline-none"
      tabIndex={0}
      role="group"
      aria-label={`${label}. ${tooltip.hint}`}
      aria-describedby={tipId}
      data-testid="chart-daily"
      onKeyDown={onKey}
      onFocus={() => setActive((a) => a ?? last)}
      onBlur={() => setActive(null)}
      onPointerMove={onMove}
      onPointerLeave={() => setActive(null)}
    >
      {svg}
      <p id={tipId} role="status" aria-live="polite" className="sr-only">
        {text}
      </p>
      {active !== null && (
        <div
          aria-hidden
          data-testid="chart-tooltip"
          className="t-s-caption pointer-events-none absolute top-0 z-10 rounded-(--ml-radius-xs) bg-(--ml-bg-inverse) px-(--ml-space-8) py-[4px] whitespace-nowrap text-(--ml-text-on-brand) tabular-nums"
          style={{
            left: `${pct}%`,
            transform: `translateX(${pct > 70 ? "-100%" : pct < 20 ? "0" : "-50%"})`,
          }}
        >
          {text}
        </div>
      )}
    </div>
  );
}
