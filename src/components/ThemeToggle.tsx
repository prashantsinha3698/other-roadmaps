"use client";

import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";

const listeners = new Set<() => void>();
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
const read = () => (document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark");

/** Same "theme" key and data-theme attribute as the main site and the Salesforce roadmap. */
export default function ThemeToggle() {
  const theme = useSyncExternalStore(subscribe, read, () => null);
  const toggle = () => {
    const next = read() === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    try { localStorage.setItem("theme", next); } catch {}
    listeners.forEach((l) => l());
  };
  const label = theme === "light" ? "Switch to dark mode" : "Switch to light mode";
  return (
    <button type="button" className="icon-btn" onClick={toggle} aria-label={label} title={label}>
      {theme === "dark" ? <Sun size={16} aria-hidden="true" /> : theme === "light" ? <Moon size={16} aria-hidden="true" /> : null}
    </button>
  );
}
