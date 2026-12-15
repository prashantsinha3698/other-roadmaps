"use client";
/** Progress in localStorage, shared by every component on the page and by other tabs. */
import { useCallback, useSyncExternalStore } from "react";
import { emptyProgress, parseProgress, type Progress } from "./progress.ts";

const EMPTY = emptyProgress();
const cache = new Map<string, { raw: string | null; value: Progress }>();
const memory = new Map<string, string>(); // used once a write fails: storage blocked or full
const listeners = new Set<() => void>();

function readRaw(key: string) {
  if (memory.has(key)) return memory.get(key)!;
  try { return localStorage.getItem(key); } catch { return null; }
}

export function readProgress(key: string): Progress {
  const raw = readRaw(key);
  const hit = cache.get(key);
  if (hit && hit.raw === raw) return hit.value;
  let value = EMPTY;
  if (raw) try { value = parseProgress(JSON.parse(raw)); } catch { /* damaged: start clean, but don't overwrite until the reader changes something */ }
  cache.set(key, { raw, value });
  return value;
}

export function writeProgress(key: string, next: Progress) {
  const raw = JSON.stringify(next);
  try { localStorage.setItem(key, raw); } catch { memory.set(key, raw); }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => { listeners.delete(listener); window.removeEventListener("storage", listener); };
}

export function useStoredProgress(key: string) {
  const progress = useSyncExternalStore(subscribe, () => readProgress(key), () => EMPTY);
  const update = useCallback((fn: (p: Progress) => Progress) => {
    const now = readProgress(key);
    const next = fn(now);
    if (next !== now) writeProgress(key, next);
  }, [key]);
  return { progress, update };
}

const never = () => () => {};
/** False on the server and during hydration, true after. Keeps saved progress out of the static HTML. */
export const useReady = () => useSyncExternalStore(never, () => true, () => false);
