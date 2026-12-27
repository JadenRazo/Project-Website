import SiteText from '../website/SiteText';
import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { flushSync } from "react-dom";
import { Activity, ArrowRight, ExternalLink, Github } from "lucide-react";
import { useLocation } from "react-router-dom";
import { projectFilms } from "../../data/projectFilms";
import { useSiteContent } from "../../lib/site-content";
import ProjectFilmPlayer from "./ProjectFilmPlayer";
import "./project-films.css";

export default function ProjectFilms() {
  const siteContent = useSiteContent();
  const copy = siteContent['projects-home'];
  const settings = siteContent['project-settings'];
  const descriptions = {
    'raizhost': siteContent['film-raizhost'],
    'cloudcostmcp': siteContent['film-cloudcostmcp'],
    'tickethacker': siteContent['film-tickethacker'],
    'llm-lint': siteContent['film-llm-lint'],
    'sre-reference-app': siteContent['film-sre-reference-app'],
    'sre-landing-zone': siteContent['film-sre-landing-zone'],
  };
  const films = projectFilms.map(film => ({ ...film, ...descriptions[film.id as keyof typeof descriptions] }));
  const [activeFilm, setActiveFilm] = useState<string | null>(null);
  const { hash } = useLocation();

  useEffect(() => {
    // This page loads on demand, so the browser finds no card yet when it
    // arrives at an address such as /projects#film-llm-lint.
    if (hash.startsWith("#film-"))
      document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: "instant" });
  }, [hash]);

  return (
    <section id="films" aria-labelledby="films-title" className="project-films">
      <div className="projects-heading">
        <h2 id="films-title">
          <span data-rh="projects-home.title">{copy.title}</span>{" "}
          <span className="projects-heading-accent" data-rh="projects-home.accent">{copy.accent}</span>
        </h2>
        <p data-rh="projects-home.eyebrow">{copy.eyebrow}</p>
      </div>
      {films.map((film, index) => (
        <article
          key={film.id}
          id={`film-${film.id}`}
          className="film-card"
          data-project={film.id}
          aria-labelledby={`film-title-${film.id}`}
          style={{ "--film-accent": film.color } as CSSProperties}
        >
          <ProjectFilmPlayer
            film={film}
            active={activeFilm === film.id}
            onActivate={() => {
              // Mount inside the play gesture to preserve mobile activation.
              flushSync(() => setActiveFilm(film.id));
            }}
          />
          <div className="film-card-copy">
            <p className="film-card-number"><SiteText entry="copy-horizontal-project-gallery-1" name="textbb17df766ac9a5b4" after />{String(index + 1).padStart(2, "0")}
            </p>
            <h3 id={`film-title-${film.id}`} data-rh={`film-${film.id}.title`}>{film.title}</h3>
            {settings.showCategories && <p className="film-card-category" data-rh={`film-${film.id}.category`}>{film.category}</p>}
            <p id={`film-summary-${film.id}`} className="film-card-summary" data-rh={`film-${film.id}.summary`}>{film.summary}</p>
            {settings.showTags && <ul
              data-rh-control="project-settings.showTags"
              className="film-card-tags"
              aria-label={`${film.title} technologies`}
            >
              {film.tags.map((tag) => (
                <li key={tag}>{tag}</li>
              ))}
            </ul>}
            <div className="film-card-links">
              {film.liveUrl && (
                <a
                  href={film.liveUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="is-main"
                >
                  {film.liveLabel}{" "}
                  <ExternalLink size={15} aria-hidden="true" />
                </a>
              )}
              <a href={film.evidenceUrl} target="_blank" rel="noopener noreferrer">
                {film.evidenceUrl.startsWith("https://github.com/")
                  ? <Github size={15} aria-hidden="true" />
                  : <Activity size={15} aria-hidden="true" />}{" "}
                {film.evidenceLabel}
              </a>
            </div>
            <a
              href={`mailto:contact@jadenrazo.dev?subject=${encodeURIComponent(`Let’s talk about ${film.title}`)}`}
              className="film-card-inquiry"
            >
              <span data-rh="projects-home.inquiry">{copy.inquiry}</span>{" "}
              <ArrowRight size={15} aria-hidden="true" />
            </a>
          </div>
        </article>
      ))}
    </section>
  );
}
