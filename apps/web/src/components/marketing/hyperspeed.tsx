"use client";

import { useState } from "react";
import ReactBitsHyperspeed from "./Hyperspeed";

export function Hyperspeed() {
  const [fallback] = useState(() => {
    if (typeof window === "undefined") return true;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion) return true;

    const canvas = document.createElement("canvas");
    return !(canvas.getContext("webgl2") || canvas.getContext("webgl"));
  });

  return (
    <div
      className={`hyperspeed-canvas absolute inset-0 ${fallback ? "hyperspeed-static-fallback" : ""}`}
      aria-hidden="true"
    >
      {!fallback && (
        <ReactBitsHyperspeed
          curve="winding"
          curvature={0.75}
          speed={0.55}
          boost={3}
          fov={90}
          boostFov={125}
          lanes={3}
          roadWidth={10}
          medianWidth={2}
          density={36}
          trailLength={0.9}
          lightSize={0.9}
          poles={16}
          poleHeight={0.9}
          dust={80}
          glow={0.45}
          reflections={0.35}
          roadOpacity={0.12}
          steer={0.28}
          tailColors={["#2778ff", "#3e67c9", "#1a4e9c"]}
          headColors={["#55d7ff", "#75a9ff", "#0f86a8"]}
          poleColors={["#55d7ff"]}
          roadColor="#07111f"
          lineColor="#3a73b8"
          background="transparent"
          interactive
          className="hyperspeed-hero"
        />
      )}
    </div>
  );
}
