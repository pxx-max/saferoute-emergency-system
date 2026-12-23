"use client";

import React, { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { HOTSPOT_CONFIGS, type HotspotId } from "./types";

interface CameraRigProps {
  scrollProgressRef: React.MutableRefObject<number>;
  activeHotspot: HotspotId | null;
  reducedMotion: boolean;
}

interface Keyframe {
  at: number;
  position: [number, number, number];
  target: [number, number, number];
}

/**
 * 4 GSAP ScrollTrigger-driven camera keyframes:
 *  0.00 -> 1. Hero Establishing Shot (wide angled orbit, model offset right of headline)
 *  0.34 -> 2. Exploded / Elevated Cutaway (incident triage layer separation)
 *  0.68 -> 3. Macro Material / Shader Inspection (metallic dispatch core & route shaders)
 *  1.00 -> 4. Clean CTA Dock (calm, centered frame behind glassmorphic dock)
 */
const KEYFRAMES: Keyframe[] = [
  { at: 0.0, position: [7.1, 5.1, 8.4], target: [-1.15, 0.25, 0.0] },
  { at: 0.34, position: [5.5, 6.25, 5.85], target: [0.6, 1.15, 0.0] },
  { at: 0.68, position: [2.3, 2.15, 3.1], target: [-0.2, 0.78, 0.05] },
  { at: 1.0, position: [0.0, 5.85, 8.85], target: [0.0, -0.4, 0.0] },
];

/** Maximum cursor-driven parallax angle: strictly clamped to ±6° */
const MAX_PARALLAX_RAD = THREE.MathUtils.degToRad(6);

function smoothstep01(t: number): number {
  const c = THREE.MathUtils.clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

function sampleKeyframes(progress: number, outPos: THREE.Vector3, outTarget: THREE.Vector3) {
  const p = THREE.MathUtils.clamp(progress, 0, 1);
  for (let i = 0; i < KEYFRAMES.length - 1; i++) {
    const a = KEYFRAMES[i];
    const b = KEYFRAMES[i + 1];
    if (p <= b.at || i === KEYFRAMES.length - 2) {
      const localT = smoothstep01((p - a.at) / Math.max(0.0001, b.at - a.at));
      outPos.set(
        THREE.MathUtils.lerp(a.position[0], b.position[0], localT),
        THREE.MathUtils.lerp(a.position[1], b.position[1], localT),
        THREE.MathUtils.lerp(a.position[2], b.position[2], localT)
      );
      outTarget.set(
        THREE.MathUtils.lerp(a.target[0], b.target[0], localT),
        THREE.MathUtils.lerp(a.target[1], b.target[1], localT),
        THREE.MathUtils.lerp(a.target[2], b.target[2], localT)
      );
      return;
    }
  }
}

export default function CameraRig({
  scrollProgressRef,
  activeHotspot,
  reducedMotion,
}: CameraRigProps) {
  const { camera } = useThree();
  const pointerNorm = useRef({ x: 0, y: 0 });
  const smoothedPointer = useRef({ x: 0, y: 0 });

  const desiredPos = useRef(new THREE.Vector3(...KEYFRAMES[0].position));
  const desiredTarget = useRef(new THREE.Vector3(...KEYFRAMES[0].target));
  const currentPos = useRef(new THREE.Vector3(...KEYFRAMES[0].position));
  const currentTarget = useRef(new THREE.Vector3(...KEYFRAMES[0].target));
  const offsetVec = useRef(new THREE.Vector3());
  const spherical = useRef(new THREE.Spherical());

  // Track window pointer so cursor parallax works seamlessly across DOM overlays too
  useEffect(() => {
    if (reducedMotion) return;
    const handleMove = (e: PointerEvent) => {
      const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      const ny = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
      pointerNorm.current.x = THREE.MathUtils.clamp(nx, -1, 1);
      pointerNorm.current.y = THREE.MathUtils.clamp(ny, -1, 1);
    };
    window.addEventListener("pointermove", handleMove, { passive: true });
    return () => window.removeEventListener("pointermove", handleMove);
  }, [reducedMotion]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);

    if (activeHotspot) {
      const hs = HOTSPOT_CONFIGS.find((item) => item.id === activeHotspot);
      if (hs) {
        desiredPos.current.set(...hs.cameraPosition);
        desiredTarget.current.set(...hs.cameraTarget);
      }
    } else {
      sampleKeyframes(scrollProgressRef.current, desiredPos.current, desiredTarget.current);
    }

    if (reducedMotion) {
      currentPos.current.copy(desiredPos.current);
      currentTarget.current.copy(desiredTarget.current);
      camera.position.copy(currentPos.current);
      camera.lookAt(currentTarget.current);
      return;
    }

    // Smooth exponential damping for zero jarring jumps between scroll & hotspot clicks
    const lambda = activeHotspot ? 5.2 : 6.5;
    currentPos.current.x = THREE.MathUtils.damp(currentPos.current.x, desiredPos.current.x, lambda, dt);
    currentPos.current.y = THREE.MathUtils.damp(currentPos.current.y, desiredPos.current.y, lambda, dt);
    currentPos.current.z = THREE.MathUtils.damp(currentPos.current.z, desiredPos.current.z, lambda, dt);

    currentTarget.current.x = THREE.MathUtils.damp(currentTarget.current.x, desiredTarget.current.x, lambda, dt);
    currentTarget.current.y = THREE.MathUtils.damp(currentTarget.current.y, desiredTarget.current.y, lambda, dt);
    currentTarget.current.z = THREE.MathUtils.damp(currentTarget.current.z, desiredTarget.current.z, lambda, dt);

    smoothedPointer.current.x = THREE.MathUtils.damp(
      smoothedPointer.current.x,
      pointerNorm.current.x,
      5.0,
      dt
    );
    smoothedPointer.current.y = THREE.MathUtils.damp(
      smoothedPointer.current.y,
      pointerNorm.current.y,
      5.0,
      dt
    );

    // Apply cursor-driven angular parallax strictly clamped to ±6°
    offsetVec.current.subVectors(currentPos.current, currentTarget.current);
    spherical.current.setFromVector3(offsetVec.current);

    const yawOffset = THREE.MathUtils.clamp(
      -smoothedPointer.current.x * MAX_PARALLAX_RAD,
      -MAX_PARALLAX_RAD,
      MAX_PARALLAX_RAD
    );
    const pitchOffset = THREE.MathUtils.clamp(
      -smoothedPointer.current.y * MAX_PARALLAX_RAD * 0.65,
      -MAX_PARALLAX_RAD,
      MAX_PARALLAX_RAD
    );

    spherical.current.theta += yawOffset;
    spherical.current.phi = THREE.MathUtils.clamp(
      spherical.current.phi + pitchOffset,
      0.18,
      Math.PI * 0.48
    );

    offsetVec.current.setFromSpherical(spherical.current);
    camera.position.copy(currentTarget.current).add(offsetVec.current);
    camera.lookAt(currentTarget.current);
  });

  return null;
}
