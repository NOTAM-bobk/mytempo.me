"use client";

import { useSyncExternalStore } from "react";
import {
  BorderBeam,
  type BorderBeamProps,
} from "@/components/ui/border-beam";

type ResolvedTheme = "dark" | "light";

function subscribeTheme(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });
  return () => observer.disconnect();
}

function readTheme(): ResolvedTheme {
  return document.documentElement.getAttribute("data-theme") === "light"
    ? "light"
    : "dark";
}

function subscribeMotion(onChange: () => void) {
  const query = window.matchMedia("(prefers-reduced-motion: reduce)");
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function readReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** The app's resolved light or dark theme, following data-theme on <html>. */
export function useResolvedTheme(): ResolvedTheme {
  return useSyncExternalStore(subscribeTheme, readTheme, () => "dark");
}

function useReducedMotion() {
  return useSyncExternalStore(subscribeMotion, readReducedMotion, () => false);
}

/**
 * Beam: the app's glowing edge. Wraps a part in the Border Beam effect and
 * follows the app theme. With reduced motion the beam stays off and the
 * part keeps its static 3D bevel.
 */
export function Beam({ theme, active = true, ...props }: BorderBeamProps) {
  const resolved = useResolvedTheme();
  const reducedMotion = useReducedMotion();
  return (
    <BorderBeam
      theme={theme ?? resolved}
      active={active && !reducedMotion}
      {...props}
    />
  );
}
