import { useEffect, useState } from 'react';
import SEO from '../components/common/SEO';
import SiteText from '../components/website/SiteText';
import { WebsiteDesign, WebsiteSections } from '../components/website/Website';
import { useSiteContent } from '../lib/site-content';
import Approach from './Approach';
import Contact from './Contact';
import Hero from './Hero';
import Projects from './Projects';
import { switchLook, tellBrowser } from './look';
import { useWayTo, type Part } from './parts';

const RECORD = 'https://github.com/JadenRazo/sre-reference-app/blob/main/docs/chaos-experiments.md';

/** Where the menu can lead on this page. The writing stands in the part "services". */
const PARTS: Record<string, Part | undefined> = {
  '#about': 'about',
  '#projects': 'projects',
  '#services': 'services',
  '#writing': 'services',
  '#contact': 'contact',
};

function LookSwitch() {
  return (
    <button type="button" className="look" aria-label="Switch between day and night" onClick={switchLook}>
      <svg viewBox="0 0 60 34" aria-hidden="true" focusable="false">
        <rect x="1.5" y="1.5" width="57" height="31" rx="15.5" />
        <circle className="knob" cx="17" cy="17" r="12" />
        <g className="sun-i">
          <circle cx="17" cy="17" r="3.8" />
          <path d="M17 8.6v1.8M17 23.6v1.8M8.6 17h1.8M23.6 17h1.8M11.1 11.1l1.2 1.2M21.7 21.7l1.2 1.2M11.1 22.9l1.2-1.2M21.7 12.3l1.2-1.2" />
        </g>
        <path className="moon-i" d="M45.5 10.5a7.2 7.2 0 1 0 4.3 9.6 6 6 0 0 1-4.3-9.6z" />
      </svg>
    </button>
  );
}

function useOwnerPages() {
  return useSiteContent()['website-pages'].filter((page) => page.path !== '/' && page.enabled && page.inNavigation);
}

function Header() {
  const links = useSiteContent()['navigation-links'];
  const pages = useOwnerPages();
  const wayTo = useWayTo();
  const leads = ({ href }: { href: string }) => {
    const part = PARTS[href];
    return !part || Boolean(wayTo(part, ''));
  };
  return (
    <header className="top">
      <div className="wrap">
        <a className="name" href="#top">
          <SiteText entry="copy-navigation-bar-1" name="textf2888132b55cd3b7" />
        </a>
        <nav aria-label="Main">
          {links.filter(leads).map((link) => (
            <a key={link.id} href={link.href}>
              {link.name}
            </a>
          ))}
          {pages.map((page) => (
            <a key={page.id} href={page.path}>
              {page.title}
            </a>
          ))}
        </nav>
        <LookSwitch />
        <a className="btn small" href={wayTo('contact', '/contact')}>
          <SiteText entry="copy-navigation-bar-1" name="text2b5c3d26721ae9c3" />
        </a>
      </div>
    </header>
  );
}

/** What the marbles on top show, where the times come from, and the certificates. */
function Record() {
  return (
    <section className="field work record" id="about" aria-label="Record and certificates">
      <div className="wrap">
        <p className="proof">
          <span>
            <SiteText entry="home-record" name="text" />
          </span>{' '}
          <a className="go" href={RECORD}>
            <SiteText entry="home-record" name="link" />
          </a>
        </p>
        <ul className="facts">
          <li>
            <SiteText entry="hero" name="availability" />
          </li>
          <li>
            <SiteText entry="home-record" name="fact2" />
          </li>
          <li>
            <SiteText entry="home-record" name="fact3" />
          </li>
        </ul>
      </div>
    </section>
  );
}

/** The page is built once and read for months, so the browser corrects the year. */
function useYear() {
  const [year, setYear] = useState(2026);
  useEffect(() => setYear(new Date().getFullYear()), []);
  return year;
}

function Foot() {
  const year = useYear();
  const all = useSiteContent()['website-pages'];
  const own = useOwnerPages();
  const inside = (
    [
      ['/about', 'text4efca0d10c5feb8e'],
      ['/projects', 'text9e387fd6a5b53ceb'],
      ['/blog', 'text8c6bc099534a0251'],
      ['/status', 'status'],
    ] as const
  ).filter(([path]) => all.some((page) => page.path === path && page.enabled));
  const known: readonly string[] = inside.map(([path]) => path);
  return (
    <footer className="foot">
      <div className="wrap">
        <span>
          © {year} <SiteText entry="copy-navigation-bar-1" name="textf2888132b55cd3b7" />
        </span>
        {inside.map(([path, name]) => (
          <a key={path} href={path}>
            <SiteText entry="copy-footer-1" name={name} />
          </a>
        ))}
        {own
          .filter((page) => !known.includes(page.path))
          .map((page) => (
            <a key={page.id} href={page.path}>
              {page.title}
            </a>
          ))}
        <a href="https://www.linkedin.com/in/JadenRazo">
          <SiteText entry="copy-footer-1" name="textdd84425b72da12c6" />
        </a>
        <a href="https://github.com/JadenRazo">
          <SiteText entry="copy-footer-1" name="textf911e414cf6bdfc5" />
        </a>
      </div>
    </footer>
  );
}

export default function Home() {
  const page = useSiteContent()['website-pages'].find((one) => one.id === 'home')!;
  const wayTo = useWayTo();
  useEffect(tellBrowser, []);
  return (
    <>
      <SEO
        title={page.title}
        description={
          page.description ||
          'AWS cloud and DevOps engineer building reliable, secure, cost-aware systems with Terraform, Go, TypeScript, SRE practices, and inspectable operational evidence.'
        }
        path="/"
      />
      <WebsiteDesign />
      <a className="skip" href={wayTo('projects', '#top')}>
        Skip to the work
      </a>
      <Header />
      <main id="top">
        <WebsiteSections
          page={page}
          native={{
            hero: <Hero />,
            about: <Record />,
            projects: <Projects />,
            services: <Approach />,
            contact: <Contact />,
          }}
        />
      </main>
      <Foot />
    </>
  );
}
