"use client";

import React, { useRef } from "react";
import { Html } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { computeExplodeWeight } from "./SafeRouteScene";
import { HOTSPOT_CONFIGS, type HotspotId } from "./types";

interface HotspotsProps {
  scrollProgressRef: React.MutableRefObject<number>;
  activeHotspot: HotspotId | null;
  onSelectHotspot: (id: HotspotId) => void;
}

export default function Hotspots({
  scrollProgressRef,
  activeHotspot,
  onSelectHotspot,
}: HotspotsProps) {
  const groupRefs = useRef<Record<HotspotId, THREE.Group | null>>({
    beacon: null,
    ring: null,
    core: null,
  });

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const explode = computeExplodeWeight(scrollProgressRef.current);
    const liftMap: Record<HotspotId, number> = {
      beacon: explode * 1.25,
      ring: explode * 0.55,
      core: explode * 0.65,
    };

    for (const hs of HOTSPOT_CONFIGS) {
      const grp = groupRefs.current[hs.id];
      if (!grp) continue;
      const targetY = hs.position[1] + liftMap[hs.id];
      grp.position.y = THREE.MathUtils.damp(grp.position.y, targetY, 6, dt);
    }
  });

  return (
    <group position={[0.45, -0.2, 0]}>
      {HOTSPOT_CONFIGS.map((hs, idx) => {
        const selected = activeHotspot === hs.id;
        return (
          <group
            key={hs.id}
            ref={(el) => {
              groupRefs.current[hs.id] = el;
            }}
            position={hs.position}
          >
            {/* 3D Invisible Click Hit-Target */}
            <mesh
              onClick={(e) => {
                e.stopPropagation();
                onSelectHotspot(hs.id);
              }}
            >
              <sphereGeometry args={[0.32, 12, 12]} />
              <meshBasicMaterial transparent opacity={0} depthWrite={false} />
            </mesh>

            {/* Crisp WCAG-AA DOM Hotspot Pill anchored in 3D space */}
            <Html center distanceFactor={11} zIndexRange={[20, 0]}>
              <button
                type="button"
                onClick={() => onSelectHotspot(hs.id)}
                aria-label={`Inspect ${hs.label}`}
                className={`group flex items-center gap-2 rounded-full border px-3 py-1.5 text-left font-mono text-[11px] font-semibold whitespace-nowrap shadow-xl backdrop-blur-md transition-transform hover:scale-105 ${
                  selected
                    ? "bg-[#0B0D10]/95 text-white ring-2 ring-amber-400/60"
                    : "bg-[#0B0D10]/85 text-gray-100 hover:bg-[#11161E]/95"
                }`}
                style={{
                  borderColor: hs.accentHex,
                }}
              >
                <span
                  className="inline-block h-2.5 w-2.5 rounded-full"
                  style={{
                    backgroundColor: hs.accentHex,
                    boxShadow: `0 0 10px ${hs.accentHex}`,
                  }}
                />
                <span className="text-gray-400">0{idx + 1}</span>
                <span>{hs.label}</span>
              </button>
            </Html>
          </group>
        );
      })}
    </group>
  );
}
