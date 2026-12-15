"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { ArrowUpRight, Menu, X } from "lucide-react";
import { mainNav, site } from "@/lib/site";
import { GitHubIcon, LinkedInIcon, CodewarsIcon } from "./SocialIcons";
import ThemeToggle from "./ThemeToggle";

/** The main site's header. Its links are plain anchors: they lead to another app on the same domain. */
export default function SiteHeader() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const mq = window.matchMedia("(min-width: 761px)");
    const onMq = () => mq.matches && setOpen(false);
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    mq.addEventListener("change", onMq);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKey);
      mq.removeEventListener("change", onMq);
    };
  }, [open]);

  const current = (href: string) => (href === "/roadmaps" ? "page" : undefined);

  return (
    <header className={`site-header${scrolled || open ? " is-scrolled" : ""}`}>
      <div className="wrap">
        <div className="header-brand">
          <button type="button" className="icon-btn menu-btn" onClick={() => setOpen((o) => !o)} aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} aria-controls="mobile-menu">
            {open ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />}
          </button>
          <a href={mainNav[0].href} className="wordmark" aria-label={`${site.name}, home`}>
            <span className="wordmark-dot" aria-hidden="true" />
            PRASHANT SINHA
          </a>
        </div>
        <nav className="site-nav" aria-label="Main">
          {mainNav.map((l) => <a key={l.href} href={l.href} className="nav-link" aria-current={current(l.href)}>{l.label}</a>)}
        </nav>
        <div className="header-actions">
          <a href={site.portfolioUrl} className="btn btn-primary btn-sm header-cta" aria-label="Portfolio">
            <span className="header-cta-text">Portfolio</span> <ArrowUpRight size={14} aria-hidden="true" />
          </a>
          <ThemeToggle />
        </div>
      </div>
      {open && (
        <div id="mobile-menu" className="mobile-menu" role="dialog" aria-modal="true" aria-label="Menu">
          <nav aria-label="Mobile">
            <ul>
              {mainNav.map((l, i) => (
                <li key={l.href} style={{ "--i": i } as CSSProperties}>
                  <a href={l.href} aria-current={current(l.href)}>
                    <span className="mobile-menu-num">{String(i + 1).padStart(2, "0")}</span>
                    <span className="mobile-menu-label">{l.label}</span>
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <div className="mobile-menu-foot" style={{ "--i": mainNav.length } as CSSProperties}>
            <a href={site.portfolioUrl} className="btn btn-primary">Projects, experience &amp; résumé <ArrowUpRight size={16} aria-hidden="true" /></a>
            <div className="mobile-menu-social">
              <a href={site.social.github} target="_blank" rel="noreferrer" aria-label="GitHub"><GitHubIcon size={16} /></a>
              <a href={site.social.linkedin} target="_blank" rel="noreferrer" aria-label="LinkedIn"><LinkedInIcon size={16} /></a>
              <a href={site.social.codewars} target="_blank" rel="noreferrer" aria-label="Codewars"><CodewarsIcon size={16} /></a>
              <span>{site.location.split(",")[0]}, India · IST</span>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
