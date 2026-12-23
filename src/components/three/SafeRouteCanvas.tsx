"use client";

import React, { Suspense } from "react";
import { Canvas } from "@react-three/fiber";
import { Bloom, EffectComposer, Vignette } from "@react-three/postprocessing";
import CameraRig from "./CameraRig";
import Hotspots from "./Hotspots";
import SafeRouteScene from "./SafeRouteScene";
import StaticFallback from "./StaticFallback";
import type { HotspotId } from "./types";

interface SafeRouteCanvasProps {
  scrollProgressRef: React.MutableRefObject<number>;
  activeHotspot: HotspotId | null;
  onSelectHotspot: (id: HotspotId) => void;
  liteMode: boolean;
  reducedMotion: boolean;
}

export default function SafeRouteCanvas({
  scrollProgressRef,
  activeHotspot,
  onSelectHotspot,
  liteMode,
  reducedMotion,
}: SafeRouteCanvasProps) {
  // Lite / Static Mode completely disables WebGL & post-processing
  if (liteMode) {
    return (
      <StaticFallback
        activeHotspot={activeHotspot}
        onSelectHotspot={onSelectHotspot}
      />
    );
  }

  return (
    <Suspense fallback={<StaticFallback isPoster />}>
      <Canvas
        dpr={[1, 1.75]}
        camera={{ fov: 40, near: 0.1, far: 70, position: [7.1, 5.1, 8.4] }}
        gl={{
          antialias: true,
          powerPreference: "high-performance",
          alpha: false,
        }}
        className="h-full w-full"
      >
        <color attach="background" args={["#0B0D10"]} />
        <fog attach="fog" args={["#0B0D10", 12.5, 25]} />

        {/* Studio Rim & Tactical Accent Lighting */}
        <ambientLight intensity={0.48} />
        <hemisphereLight args={["#E2E8F0", "#0B0D10", 0.55]} />
        <directionalLight
          position={[7, 10, 6]}
          intensity={1.55}
          color="#FDE68A"
        />
        <directionalLight
          position={[-8, 5, -6]}
          intensity={1.05}
          color="#06B6D4"
        />
        <pointLight position={[0.45, 1.6, 0]} intensity={1.6} distance={7} color="#F59E0B" />
        <pointLight position={[-1.4, 2.2, 1.2]} intensity={1.1} distance={5} color="#EF4444" />

        <SafeRouteScene
          scrollProgressRef={scrollProgressRef}
          reducedMotion={reducedMotion}
        />

        <Hotspots
          scrollProgressRef={scrollProgressRef}
          activeHotspot={activeHotspot}
          onSelectHotspot={onSelectHotspot}
        />

        <CameraRig
          scrollProgressRef={scrollProgressRef}
          activeHotspot={activeHotspot}
          reducedMotion={reducedMotion}
        />

        {/* Lightweight Post-Processing (Subtle Emissive Bloom + Vignette) */}
        <EffectComposer multisampling={0}>
          <Bloom
            luminanceThreshold={0.78}
            mipmapBlur
            intensity={0.62}
            radius={0.55}
          />
          <Vignette eskil={false} offset={0.2} darkness={0.7} />
        </EffectComposer>
      </Canvas>
    </Suspense>
  );
}
