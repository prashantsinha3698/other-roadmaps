"use client";

import { useEffect } from "react";

/** One listener for every Copy button that renderCode() puts in the HTML. Renders nothing. */
export default function CopyCode() {
  useEffect(() => {
    const onClick = async (e: MouseEvent) => {
      const btn = (e.target as Element).closest?.<HTMLButtonElement>("button[data-copy]");
      const code = btn?.closest(".code")?.querySelector("pre")?.innerText;
      if (!btn || !code) return;
      try { await navigator.clipboard.writeText(code.replace(/\n$/, "") + "\n"); btn.textContent = "Copied"; btn.dataset.done = ""; }
      catch { btn.textContent = "Press ⌘/Ctrl+C"; getSelection()?.selectAllChildren(btn.closest(".code")!.querySelector("pre")!); }
      setTimeout(() => { btn.textContent = "Copy"; delete btn.dataset.done; }, 1800);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);
  return null;
}
