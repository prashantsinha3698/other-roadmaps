import { site } from "@/lib/site";
import ReturnToTop from "./ReturnToTop";

const links = [
  { href: site.social.github, label: "GITHUB" },
  { href: site.social.linkedin, label: "LINKEDIN" },
  { href: site.social.codewars, label: "CODEWARS" },
  { href: site.portfolioUrl, label: "PORTFOLIO" },
];

export default function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="wrap">
        <div className="footer-layout">
          <div className="footer-left">
            <div className="footer-title"><span>PRASHANT SINHA</span><span className="spinner" aria-hidden="true">/</span></div>
            <div className="footer-role">Salesforce Developer · Learner · Independent Builder</div>
            <div className="footer-built">Free roadmaps. No account and no ads: progress stays in your browser.</div>
            <div className="bracket-links">
              {links.map((l) => <a key={l.label} href={l.href} target="_blank" rel="noopener noreferrer">[ {l.label} ]</a>)}
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- the main site's page, not this app's */}
              <a href="/privacy">[ PRIVACY ]</a>
            </div>
          </div>
          <div className="footer-right">
            <div><small>LOCATION BASE</small><strong>{site.location}</strong></div>
            <ReturnToTop />
          </div>
        </div>
        <div className="footer-copy">© {new Date().getFullYear()} Prashant Sinha · prashantsinha.dev · Independent study material, not affiliated with or endorsed by Anthropic, OpenAI, LangChain or the Python Software Foundation.</div>
      </div>
    </footer>
  );
}
