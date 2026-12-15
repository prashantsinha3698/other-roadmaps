"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import type { Outline, Progress } from "@/lib/progress";
import { useReady, useStoredProgress } from "@/lib/store";

type Value = {
  outline: Outline;
  progress: Progress;
  ready: boolean;
  update: (fn: (p: Progress) => Progress) => void;
  setDone: (key: string, on: boolean) => void;
};

const Ctx = createContext<Value | null>(null);

export function useRoadmap() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useRoadmap needs RoadmapProvider");
  return v;
}

export default function RoadmapProvider({ outline, children }: { outline: Outline; children: ReactNode }) {
  const { progress, update } = useStoredProgress(outline.storageKey);
  const ready = useReady();
  const value = useMemo<Value>(() => ({
    outline, progress, ready, update,
    setDone: (key, on) => update((p) => {
      const done = { ...p.done };
      if (on) done[key] = Date.now(); else delete done[key];
      return { ...p, done };
    }),
  }), [outline, progress, ready, update]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
