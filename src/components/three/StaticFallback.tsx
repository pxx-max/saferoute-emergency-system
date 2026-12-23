"use client";

import React from "react";
import { HOTSPOT_CONFIGS, type HotspotId } from "./types";

interface StaticFallbackProps {
  activeHotspot?: HotspotId | null;
  onSelectHotspot?: (id: HotspotId) => void;
  isPoster?: boolean;
}

/**
 * Crisp 2D Tactical Blueprint Fallback.
 * Rendered when "Lite / Static Mode" is active OR as the <Suspense> poster
 * while the WebGL scene hydrates.
 */
export default function StaticFallback({
  activeHotspot = null,
  onSelectHotspot,
  isPoster = false,
}: StaticFallbackProps) {
  const hotspotCoords: Record<HotspotId, { cx: number; cy: number }> = {
    beacon: { cx: 310, cy: 235 },
    core: { cx: 520, cy: 265 },
    ring: { cx: 720, cy: 295 },
  };

  return (
    <div
      className="relative flex h-full w-full items-center justify-center overflow-hidden bg-[#0B0D10]"
      aria-label={
        isPoster
          ? "Hydrating SafeRoute 3D Tactical Grid..."
          : "SafeRoute 2D Tactical Blueprint (Lite / Static Mode)"
      }
    >
      {/* Radial ambient glow */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(circle at 58% 48%, rgba(245,158,11,0.12), rgba(6,182,212,0.06) 36%, rgba(11,13,16,0.96) 72%)",
        }}
      />

      <svg
        viewBox="0 0 1000 600"
        className="h-full w-full max-w-6xl opacity-95"
        role="img"
        aria-label="SafeRoute Bengaluru Tactical Grid Schematic"
      >
        <defs>
          <pattern id="bp-grid" width="40" height="40" patternUnits="userSpaceOnUse">
            <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#1E293B" strokeWidth="0.9" />
          </pattern>
          <linearGradient id="route-amber" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.15" />
            <stop offset="50%" stopColor="#F59E0B" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#06B6D4" stopOpacity="0.8" />
          </linearGradient>
        </defs>

        {/* Isometric blueprint deck */}
        <g transform="translate(520, 300)">
          <polygon
            points="0,-190 360,-20 0,165 -360,-20"
            fill="url(#bp-grid)"
            stroke="#334155"
            strokeWidth="1.5"
          />
          <polygon
            points="0,-150 280,-16 0,128 -280,-16"
            fill="none"
            stroke="#1E293B"
            strokeDasharray="6 6"
            strokeWidth="1.2"
          />

          {/* Orbiting Telemetry Rings */}
          <ellipse
            cx="0"
            cy="-20"
            rx="235"
            ry="102"
            fill="none"
            stroke="#06B6D4"
            strokeOpacity="0.65"
            strokeWidth="2"
            strokeDasharray="10 6"
          />
          <ellipse
            cx="0"
            cy="-32"
            rx="145"
            ry="64"
            fill="none"
            stroke="#F59E0B"
            strokeOpacity="0.7"
            strokeWidth="1.8"
          />

          {/* SafeRoute Emergency Corridors */}
          <path
            d="M -220,-15 L -70,-55 L 0,-35 L 155,25 L 245,-5"
            fill="none"
            stroke="url(#route-amber)"
            strokeWidth="3.5"
          />
          <path
            d="M -140,65 L 0,-35 L 115,-85"
            fill="none"
            stroke="#06B6D4"
            strokeWidth="2.4"
            strokeDasharray="5 4"
          />

          {/* Stylized Modular City Blocks */}
          {[
            [-210, -65, 44, 52],
            [-145, -95, 38, 66],
            [-85, -30, 42, 46],
            [75, -95, 46, 58],
            [145, -45, 50, 62],
            [-130, 30, 46, 42],
            [95, 35, 48, 50],
          ].map(([x, y, w, h], i) => (
            <rect
              key={i}
              x={x}
              y={y}
              width={w}
              height={h}
              rx={4}
              fill="#121822"
              stroke="#334155"
              strokeWidth="1.4"
            />
          ))}

          {/* Central Dispatch Core */}
          <polygon
            points="0,-92 44,-68 44,-18 0,6 -44,-18 -44,-68"
            fill="#171F2C"
            stroke="#F59E0B"
            strokeWidth="2.2"
          />
          <circle cx="0" cy="-43" r="12" fill="#F59E0B" fillOpacity="0.9" />

          {/* Critical Incident Beacon Column */}
          <line x1="-210" y1="-65" x2="-210" y2="-135" stroke="#EF4444" strokeWidth="2.5" />
          <circle cx="-210" cy="-138" r="9" fill="#EF4444" />
          <circle cx="-210" cy="-138" r="18" fill="none" stroke="#EF4444" strokeOpacity="0.45" />
        </g>

        {/* Blueprint Corner Telemetry Stamp */}
        <text x="48" y="548" fill="#9CA3AF" fontFamily="ui-monospace, monospace" fontSize="12">
          {isPoster
            ? "HYDRATING WEBGL SCENE · SAFEROUTE TACTICAL GRID v2.0"
            : "LITE / STATIC BLUEPRINT MODE · WEBGL & POST-PROCESSING DISABLED"}
        </text>

        {/* Interactive 2D Hotspot Nodes when in Lite Mode */}
        {!isPoster &&
          onSelectHotspot &&
          HOTSPOT_CONFIGS.map((hs) => {
            const pt = hotspotCoords[hs.id];
            const selected = activeHotspot === hs.id;
            return (
              <g
                key={hs.id}
                transform={`translate(${pt.cx}, ${pt.cy})`}
                onClick={() => onSelectHotspot(hs.id)}
                className="cursor-pointer"
                role="button"
                tabIndex={0}
                aria-label={`Inspect ${hs.label}`}
              >
                <circle
                  r={selected ? 24 : 18}
                  fill={hs.accentHex}
                  fillOpacity={selected ? 0.28 : 0.16}
                  stroke={hs.accentHex}
                  strokeWidth={selected ? 2.5 : 1.6}
                />
                <circle r="6" fill={hs.accentHex} />
                <rect
                  x="22"
                  y="-14"
                  width="176"
                  height="28"
                  rx="6"
                  fill="#0B0D10"
                  fillOpacity="0.88"
                  stroke={hs.accentHex}
                  strokeOpacity="0.6"
                />
                <text
                  x="32"
                  y="4"
                  fill="#F3F4F6"
                  fontFamily="ui-monospace, monospace"
                  fontSize="11"
                  fontWeight="700"
                >
                  {hs.label}
                </text>
              </g>
            );
          })}
      </svg>
    </div>
  );
}
