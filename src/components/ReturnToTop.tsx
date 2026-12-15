"use client";

import { ArrowUp } from "lucide-react";

export default function ReturnToTop() {
  const go = () => window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  return <button type="button" className="btn" onClick={go}><ArrowUp size={15} aria-hidden="true" /> Return to top</button>;
}
