"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

interface SafeRouteSceneProps {
  scrollProgressRef: React.MutableRefObject<number>;
  reducedMotion: boolean;
}

interface CityBlockSpec {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  accent?: boolean;
}

interface BeaconSpec {
  id: string;
  x: number;
  z: number;
  height: number;
  color: string;
  phase: number;
}

const CITY_BLOCKS: CityBlockSpec[] = [
  // North-West Sector (Hebbal / Yelahanka)
  { x: -2.2, z: -1.8, w: 0.72, d: 0.68, h: 0.75 },
  { x: -1.35, z: -1.95, w: 0.58, d: 0.6, h: 1.1, accent: true },
  { x: -2.35, z: -0.95, w: 0.6, d: 0.56, h: 0.52 },
  // South-West Sector (Koramangala / Jayanagar)
  { x: -1.8, z: 1.2, w: 0.74, d: 0.74, h: 0.95, accent: true },
  { x: -2.4, z: 1.95, w: 0.62, d: 0.6, h: 0.58 },
  { x: -1.05, z: 1.95, w: 0.66, d: 0.58, h: 0.82 },
  // North-East Sector (Indiranagar / MG Road)
  { x: 1.35, z: -1.85, w: 0.68, d: 0.64, h: 1.05, accent: true },
  { x: 2.25, z: -1.75, w: 0.64, d: 0.66, h: 0.68 },
  { x: 2.35, z: -0.85, w: 0.58, d: 0.58, h: 0.88 },
  // South-East Sector (Electronic City / Whitefield)
  { x: 1.45, z: 1.35, w: 0.76, d: 0.7, h: 1.18, accent: true },
  { x: 2.3, z: 1.45, w: 0.6, d: 0.62, h: 0.72 },
  { x: 1.75, z: 2.15, w: 0.68, d: 0.54, h: 0.62 },
  // Inner Ring Perimeter Blocks
  { x: -1.35, z: 0.0, w: 0.48, d: 0.86, h: 0.64 },
  { x: 1.35, z: 0.0, w: 0.48, d: 0.86, h: 0.7 },
  { x: 0.0, z: -1.45, w: 0.86, d: 0.46, h: 0.66 },
  { x: 0.0, z: 1.45, w: 0.86, d: 0.46, h: 0.6 },
];

const INCIDENT_BEACONS: BeaconSpec[] = [
  { id: "INC-CRIT-1", x: -1.8, z: 1.2, height: 1.15, color: "#EF4444", phase: 0.0 },
  { id: "INC-CRIT-2", x: 1.45, z: 1.35, height: 1.25, color: "#EF4444", phase: 1.4 },
  { id: "INC-HIGH-1", x: -1.35, z: -1.95, height: 1.18, color: "#F97316", phase: 2.2 },
  { id: "INC-MED-1", x: 1.35, z: -1.85, height: 1.12, color: "#F59E0B", phase: 3.1 },
  { id: "INC-LOW-1", x: -2.2, z: -1.8, height: 0.88, color: "#10B981", phase: 4.0 },
];

/**
 * Compute vertical cutaway separation weight [0..1] peaking during Keyframe 2
 * (Exploded / Elevated Cutaway: Incident Triage).
 */
export function computeExplodeWeight(progress: number): number {
  const center = 0.35;
  const halfWidth = 0.27;
  const dist = Math.abs(progress - center);
  if (dist >= halfWidth) return 0;
  const t = 1 - dist / halfWidth;
  return t * t * (3 - 2 * t);
}

export default function SafeRouteScene({
  scrollProgressRef,
  reducedMotion,
}: SafeRouteSceneProps) {
  const rootRef = useRef<THREE.Group>(null);
  const cityLayerRef = useRef<THREE.Group>(null);
  const beaconLayerRef = useRef<THREE.Group>(null);
  const coreGroupRef = useRef<THREE.Group>(null);
  const outerRingRef = useRef<THREE.Group>(null);
  const innerRingRef = useRef<THREE.Group>(null);
  const beaconRefs = useRef<(THREE.Mesh | null)[]>([]);

  /* =========================================================================
   * HOW TO SWAP THIS PROCEDURAL ASSEMBLY FOR A REAL COMPRESSED .GLB ASSET:
   *
   * 1. Place your Draco/Meshopt-compressed model at `public/models/saferoute_grid.glb`.
   * 2. Import `useGLTF` from `@react-three/drei` at the top of this file:
   *      import { useGLTF } from "@react-three/drei";
   * 3. Load and render the GLTF scene inside `<group ref={rootRef}>`:
   *      const { scene } = useGLTF("/models/saferoute_grid.glb");
   *      return <primitive object={scene} scale={1.0} position={[0, 0, 0]} />;
   * 4. Preload at module scope so Suspense hydrates without waterfall delay:
   *      useGLTF.preload("/models/saferoute_grid.glb");
   * ========================================================================= */

  // Procedural geometries, materials, and custom route shader (all explicitly disposed on unmount)
  const resources = useMemo(() => {
    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    const textures: THREE.Texture[] = [];

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      geometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      materials.push(m);
      return m;
    };

    // Procedural tactical grid data texture for the machined base chassis
    const size = 128;
    const data = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const idx = (y * size + x) * 4;
        const border = x % 16 === 0 || y % 16 === 0;
        const major = x % 64 === 0 || y % 64 === 0;
        const c = major ? 58 : border ? 32 : 17;
        data[idx] = c;
        data[idx + 1] = Math.round(c * 1.15);
        data[idx + 2] = Math.round(c * 1.38);
        data[idx + 3] = 255;
      }
    }
    const gridTexture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    gridTexture.wrapS = THREE.RepeatWrapping;
    gridTexture.wrapT = THREE.RepeatWrapping;
    gridTexture.repeat.set(4, 4);
    gridTexture.needsUpdate = true;
    textures.push(gridTexture);

    // Base chassis slab
    const baseSlabGeo = trackGeo(new THREE.BoxGeometry(6.4, 0.22, 6.4));
    const baseRimGeo = trackGeo(new THREE.BoxGeometry(6.52, 0.06, 6.52));
    const unitBoxGeo = trackGeo(new THREE.BoxGeometry(1, 1, 1));
    const coreCrystalGeo = trackGeo(new THREE.OctahedronGeometry(0.46, 1));
    const coreShellGeo = trackGeo(new THREE.IcosahedronGeometry(0.66, 1));
    const corePedestalGeo = trackGeo(new THREE.CylinderGeometry(0.68, 0.84, 0.34, 24));
    const outerRingGeo = trackGeo(new THREE.TorusGeometry(2.42, 0.032, 16, 96));
    const innerRingGeo = trackGeo(new THREE.TorusGeometry(1.62, 0.026, 16, 80));
    const droneNodeGeo = trackGeo(new THREE.SphereGeometry(0.085, 16, 16));
    const beaconOrbGeo = trackGeo(new THREE.SphereGeometry(0.12, 20, 20));
    const beaconStemGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 1.0, 10));
    const beaconHaloGeo = trackGeo(new THREE.RingGeometry(0.18, 0.26, 28));
    const corridorGeo = trackGeo(new THREE.PlaneGeometry(5.8, 0.16, 32, 1));

    const baseSlabMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: "#11161F",
        map: gridTexture,
        metalness: 0.72,
        roughness: 0.34,
      })
    );

    const baseRimMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: "#1E293B",
        emissive: "#06B6D4",
        emissiveIntensity: 0.22,
        metalness: 0.85,
        roughness: 0.22,
      })
    );

    const blockMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: "#161E2B",
        metalness: 0.68,
        roughness: 0.32,
      })
    );

    const blockAccentMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: "#1D283A",
        emissive: "#0F172A",
        emissiveIntensity: 0.5,
        metalness: 0.8,
        roughness: 0.22,
      })
    );

    const corePedestalMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: "#1A2230",
        metalness: 0.88,
        roughness: 0.2,
      })
    );

    const coreCrystalMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: "#F59E0B",
        emissive: "#F59E0B",
        emissiveIntensity: 1.45,
        metalness: 0.35,
        roughness: 0.15,
      })
    );

    const coreShellMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: "#FBBF24",
        emissive: "#F59E0B",
        emissiveIntensity: 0.5,
        wireframe: true,
        transparent: true,
        opacity: 0.55,
      })
    );

    const cyanRingMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: "#06B6D4",
        emissive: "#06B6D4",
        emissiveIntensity: 1.25,
        metalness: 0.5,
        roughness: 0.2,
      })
    );

    const amberRingMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: "#F59E0B",
        emissive: "#F59E0B",
        emissiveIntensity: 1.05,
        metalness: 0.6,
        roughness: 0.2,
      })
    );

    // Custom GLSL ShaderMaterial for animated SafeRoute dispatch corridors
    const routeShaderMat = trackMat(
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: {
          uTime: { value: 1.2 },
          uColorA: { value: new THREE.Color("#F59E0B") },
          uColorB: { value: new THREE.Color("#06B6D4") },
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform vec3 uColorA;
          uniform vec3 uColorB;
          varying vec2 vUv;
          void main() {
            float pulseA = smoothstep(0.75, 1.0, sin((vUv.x * 16.0) - uTime * 3.4) * 0.5 + 0.5);
            float pulseB = smoothstep(0.80, 1.0, sin((vUv.x * 12.0) + uTime * 2.6) * 0.5 + 0.5);
            float edge = 1.0 - abs(vUv.y - 0.5) * 2.0;
            edge = smoothstep(0.05, 0.85, edge);
            vec3 col = mix(uColorB * 0.35, uColorA, pulseA) + uColorB * pulseB * 0.85;
            float alpha = edge * (0.32 + pulseA * 0.68 + pulseB * 0.45);
            gl_FragColor = vec4(col * 1.4, clamp(alpha, 0.0, 0.96));
          }
        `,
      })
    );

    const beaconMaterials = INCIDENT_BEACONS.map((b) =>
      trackMat(
        new THREE.MeshStandardMaterial({
          color: b.color,
          emissive: b.color,
          emissiveIntensity: 1.5,
          roughness: 0.2,
          metalness: 0.2,
        })
      )
    );

    return {
      geometries,
      materials,
      textures,
      baseSlabGeo,
      baseRimGeo,
      unitBoxGeo,
      coreCrystalGeo,
      coreShellGeo,
      corePedestalGeo,
      outerRingGeo,
      innerRingGeo,
      droneNodeGeo,
      beaconOrbGeo,
      beaconStemGeo,
      beaconHaloGeo,
      corridorGeo,
      baseSlabMat,
      baseRimMat,
      blockMat,
      blockAccentMat,
      corePedestalMat,
      coreCrystalMat,
      coreShellMat,
      cyanRingMat,
      amberRingMat,
      routeShaderMat,
      beaconMaterials,
    };
  }, []);

  // Explicit disposal of all procedural geometries, materials, and textures on unmount
  useEffect(() => {
    return () => {
      resources.geometries.forEach((g) => g.dispose());
      resources.materials.forEach((m) => m.dispose());
      resources.textures.forEach((t) => t.dispose());
    };
  }, [resources]);

  useFrame((state, delta) => {
    const t = state.clock.getElapsedTime();
    const dt = Math.min(delta, 0.05);
    const explode = computeExplodeWeight(scrollProgressRef.current);

    // Subtle idle breathing motion (disabled when reducedMotion is active)
    if (rootRef.current) {
      const targetY = reducedMotion ? 0 : Math.sin(t * 1.15) * 0.065;
      rootRef.current.position.y = THREE.MathUtils.damp(rootRef.current.position.y, targetY, 4, dt);
    }

    // Cutaway layer separation on Keyframe 2
    if (cityLayerRef.current) {
      cityLayerRef.current.position.y = THREE.MathUtils.damp(
        cityLayerRef.current.position.y,
        explode * 0.52,
        6,
        dt
      );
    }

    if (beaconLayerRef.current) {
      beaconLayerRef.current.position.y = THREE.MathUtils.damp(
        beaconLayerRef.current.position.y,
        explode * 1.25,
        6,
        dt
      );
    }

    if (coreGroupRef.current) {
      coreGroupRef.current.position.y = THREE.MathUtils.damp(
        coreGroupRef.current.position.y,
        0.72 + explode * 0.65,
        6,
        dt
      );
      if (!reducedMotion) {
        coreGroupRef.current.rotation.y += dt * 0.45;
      }
    }

    if (outerRingRef.current) {
      outerRingRef.current.position.y = THREE.MathUtils.damp(
        outerRingRef.current.position.y,
        0.82 + explode * 0.55,
        6,
        dt
      );
      if (!reducedMotion) {
        outerRingRef.current.rotation.z += dt * 0.32;
      }
    }

    if (innerRingRef.current) {
      innerRingRef.current.position.y = THREE.MathUtils.damp(
        innerRingRef.current.position.y,
        0.92 + explode * 0.72,
        6,
        dt
      );
      if (!reducedMotion) {
        innerRingRef.current.rotation.z -= dt * 0.48;
      }
    }

    if (!reducedMotion) {
      resources.routeShaderMat.uniforms.uTime.value = t;
      resources.beaconMaterials.forEach((mat, idx) => {
        const phase = INCIDENT_BEACONS[idx]?.phase ?? 0;
        mat.emissiveIntensity = 1.25 + Math.sin(t * 3.2 + phase) * 0.55;
      });
      beaconRefs.current.forEach((mesh, idx) => {
        if (!mesh) return;
        const phase = INCIDENT_BEACONS[idx]?.phase ?? 0;
        const s = 1 + Math.sin(t * 3.2 + phase) * 0.14;
        mesh.scale.setScalar(s);
      });
    }
  });

  return (
    <group ref={rootRef} position={[0.45, -0.2, 0]}>
      {/* LAYER 1: Machined Tactical Chassis Foundation */}
      <group>
        <mesh
          geometry={resources.baseSlabGeo}
          material={resources.baseSlabMat}
          position={[0, -0.11, 0]}
          receiveShadow
        />
        <mesh
          geometry={resources.baseRimGeo}
          material={resources.baseRimMat}
          position={[0, -0.21, 0]}
        />
      </group>

      {/* LAYER 2: Modular City Blocks & Glowing SafeRoute Shader Corridors */}
      <group ref={cityLayerRef}>
        {/* Animated East-West & North-South Emergency Transit Corridors */}
        <mesh
          geometry={resources.corridorGeo}
          material={resources.routeShaderMat}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, 0.015, 0]}
        />
        <mesh
          geometry={resources.corridorGeo}
          material={resources.routeShaderMat}
          rotation={[-Math.PI / 2, 0, Math.PI / 2]}
          position={[0, 0.018, 0]}
        />
        <mesh
          geometry={resources.corridorGeo}
          material={resources.routeShaderMat}
          rotation={[-Math.PI / 2, 0, Math.PI / 4]}
          position={[0, 0.016, 0]}
          scale={[0.85, 0.7, 1]}
        />

        {/* Central Dispatch Pedestal */}
        <mesh
          geometry={resources.corePedestalGeo}
          material={resources.corePedestalMat}
          position={[0, 0.17, 0]}
        />

        {/* Stylized Modular Bengaluru City Blocks */}
        {CITY_BLOCKS.map((b, idx) => (
          <mesh
            key={idx}
            geometry={resources.unitBoxGeo}
            material={b.accent ? resources.blockAccentMat : resources.blockMat}
            position={[b.x, b.h / 2, b.z]}
            scale={[b.w, b.h, b.d]}
            castShadow
            receiveShadow
          />
        ))}
      </group>

      {/* LAYER 3: Severity-Coded Incident Beacons (Critical/High/Medium/Low) */}
      <group ref={beaconLayerRef}>
        {INCIDENT_BEACONS.map((b, idx) => (
          <group key={b.id} position={[b.x, b.height, b.z]}>
            <mesh
              ref={(el) => {
                beaconRefs.current[idx] = el;
              }}
              geometry={resources.beaconOrbGeo}
              material={resources.beaconMaterials[idx]}
              position={[0, 0.35, 0]}
            />
            <mesh
              geometry={resources.beaconStemGeo}
              material={resources.beaconMaterials[idx]}
              position={[0, -0.15, 0]}
              scale={[1, 0.9, 1]}
            />
            <mesh
              geometry={resources.beaconHaloGeo}
              material={resources.beaconMaterials[idx]}
              rotation={[-Math.PI / 2, 0, 0]}
              position={[0, 0.35, 0]}
            />
          </group>
        ))}
      </group>

      {/* Central Metallic & Signal-Amber Dispatch Core */}
      <group ref={coreGroupRef} position={[0, 0.72, 0]}>
        <mesh geometry={resources.coreCrystalGeo} material={resources.coreCrystalMat} />
        <mesh geometry={resources.coreShellGeo} material={resources.coreShellMat} />
      </group>

      {/* Orbiting Response-Unit Telemetry Rings */}
      <group
        ref={outerRingRef}
        position={[0, 0.82, 0]}
        rotation={[Math.PI / 2 - 0.22, 0.16, 0]}
      >
        <mesh geometry={resources.outerRingGeo} material={resources.cyanRingMat} />
        {/* Orbiting Response Unit Nodes */}
        {[0, (2 * Math.PI) / 3, (4 * Math.PI) / 3].map((angle, i) => (
          <mesh
            key={i}
            geometry={resources.droneNodeGeo}
            material={resources.cyanRingMat}
            position={[Math.cos(angle) * 2.42, Math.sin(angle) * 2.42, 0]}
          />
        ))}
      </group>

      <group
        ref={innerRingRef}
        position={[0, 0.92, 0]}
        rotation={[Math.PI / 2 + 0.26, -0.18, 0]}
      >
        <mesh geometry={resources.innerRingGeo} material={resources.amberRingMat} />
      </group>
    </group>
  );
}
