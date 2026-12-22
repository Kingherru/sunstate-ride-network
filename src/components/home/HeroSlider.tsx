import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import styles from "./HeroSlider.module.css";

const slides = [
  {
    "id": "ride",
    "label": "Find a ride",
    "reverse": false,
    "title": "Are you trying to find transportation?",
    "lead": "Find a provider serving your pickup and destination. Request a one-way ride, a round trip, or several stops for a medical appointment.",
    "cta": "Request a ride",
    "href": "/book",
    "alt": "A Florida transport driver talks with a wheelchair user outside an outpatient clinic."
  },
  {
    "id": "patient",
    "label": "Patients",
    "reverse": false,
    "title": "Are you a patient?",
    "lead": "Plan your next appointment ride. Tell the provider about wheelchair access, a return pickup, or a driver who needs to wait.",
    "cta": "Plan my trip",
    "href": "/book",
    "alt": "A patient and her daughter wait on a shaded porch with an appointment folder."
  },
  {
    "id": "provider",
    "label": "Providers",
    "reverse": true,
    "title": "Are you a provider?",
    "lead": "Schedule your drivers and vehicles, find providers for referrals, and share the legs your team needs help covering.",
    "cta": "Explore provider tools",
    "href": "/for-providers",
    "alt": "A transportation business owner checks her tablet beside an accessible van."
  },
  {
    "id": "broker",
    "label": "Brokers",
    "reverse": false,
    "title": "Are you a broker?",
    "lead": "Coordinate ride requests with transportation providers in the areas your riders need. Keep pickup details, timing and handoffs together.",
    "cta": "Explore coordination",
    "href": "/how-it-works",
    "alt": "A transportation coordinator wearing a headset reviews scheduling information with a colleague."
  },
  {
    "id": "facility",
    "label": "Nursing homes",
    "reverse": true,
    "title": "Are you a nursing home?",
    "lead": "Arrange rides for residents, communicate mobility needs, and plan the return before the resident leaves for an appointment.",
    "cta": "Explore facility booking",
    "href": "/for-facilities",
    "alt": "A nursing-home team member walks beside a resident using a rollator near the facility entrance."
  },
  {
    "id": "coverage",
    "label": "Outside your area",
    "reverse": false,
    "title": "Have patients outside your area?",
    "lead": "When a patient travels beyond your usual service area, find a network provider or driver for the pickup, return, or remaining leg.",
    "cta": "Find coverage",
    "href": "/join",
    "alt": "Two transportation professionals compare a route beside their vans in North Florida."
  }
] as const;

const photoWidths = [768, 1600, 1920, 2560, 3840] as const;
// The photo covers the slide vertically as well as horizontally, including the mobile crop.
const photoSizes = "(max-width: 760px) max(100vw, 46.3rem, calc(110.23svh - 5.24rem)), max(72vw, 65.8rem, calc(177.78svh - 8.44rem)), 100vw";

function photoUrl(id: typeof slides[number]["id"], width: typeof photoWidths[number]) {
  return `/images/home-audiences/large/${id}-${width}.webp`;
}

const motionKey = "mfn.banner.motion";
const wrap = (index: number) => (index + slides.length) % slides.length;

export function HeroSlider() {
  const [current, setCurrent] = useState(0);
  const [visitedPhotos, setVisitedPhotos] = useState<readonly number[]>([0]);
  const [deviceReduced, setDeviceReduced] = useState(true);
  const [optedOut, setOptedOut] = useState(false);
  const [auto, setAuto] = useState(true);
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const touch = useRef<{ x: number; y: number } | null>(null);
  const nextButton = useRef<HTMLButtonElement>(null);
  const motion = !deviceReduced && !optedOut;

  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const syncPreference = () => setDeviceReduced(preference.matches);
    const syncVisibility = () => setHidden(document.hidden);
    try { setOptedOut(localStorage.getItem(motionKey) === "off"); } catch { /* Storage is optional. */ }
    syncPreference();
    syncVisibility();
    preference.addEventListener("change", syncPreference);
    document.addEventListener("visibilitychange", syncVisibility);
    return () => {
      preference.removeEventListener("change", syncPreference);
      document.removeEventListener("visibilitychange", syncVisibility);
    };
  }, []);

  useEffect(() => {
    if (!motion || !auto || hover || focus || hidden) return;
    const timer = window.setTimeout(() => setCurrent((index) => wrap(index + 1)), 10000);
    return () => window.clearTimeout(timer);
  }, [auto, current, focus, hidden, hover, motion]);

  useEffect(() => {
    setVisitedPhotos((visited) => visited.includes(current) ? visited : [...visited, current]);
  }, [current]);

  function choose(index: number) {
    const selected = wrap(index);
    setCurrent(selected);
    setAuto(false);
    setAnnouncement("Slide " + (selected + 1) + " of " + slides.length + ". " + slides[selected].title);
  }

  function toggleMotion() {
    const value = !optedOut;
    setOptedOut(value);
    setAuto(!value);
    try {
      if (value) localStorage.setItem(motionKey, "off");
      else localStorage.removeItem(motionKey);
    } catch { /* The choice still works for this visit. */ }
  }

  function onKey(event: KeyboardEvent<HTMLElement>) {
    if (event.ctrlKey || event.altKey || event.metaKey || (event.target as HTMLElement).closest("select")) return;
    const destinations: Record<string, number> = { ArrowLeft: current - 1, ArrowRight: current + 1, Home: 0, End: slides.length - 1 };
    if (!(event.key in destinations)) return;
    event.preventDefault();
    if ((event.target as HTMLElement).closest("article")) nextButton.current?.focus();
    choose(destinations[event.key]);
  }

  return (
    <section className={styles.hero} data-motion={motion ? "on" : "off"} aria-labelledby="hero-title"
      aria-roledescription="carousel" onKeyDown={onKey}
      onPointerEnter={(event) => { if (event.pointerType === "mouse") setHover(true); }}
      onPointerLeave={() => setHover(false)} onFocus={() => setFocus(true)}
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocus(false); }}
      onTouchStart={(event) => {
        touch.current = null;
        if (event.touches.length !== 1 || (event.target as HTMLElement).closest("button,a,select")) return;
        touch.current = { x: event.touches[0].clientX, y: event.touches[0].clientY };
      }}
      onTouchCancel={() => { touch.current = null; }}
      onTouchEnd={(event) => {
        const start = touch.current;
        touch.current = null;
        if (!start || !event.changedTouches.length) return;
        const dx = event.changedTouches[0].clientX - start.x;
        const dy = event.changedTouches[0].clientY - start.y;
        if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.4) choose(current + (dx < 0 ? 1 : -1));
      }}>
      <h1 id="hero-title" className="sr-only">My Florida NEMT transportation and provider network</h1>
      {slides.map((slide, index) => {
        const active = index === current;
        const loadLargePhoto = active || visitedPhotos.includes(index) || (motion && auto && index === wrap(current + 1));
        return (
          <article key={slide.id} id={"audience-" + slide.id} className={styles.slide}
            data-active={active} data-reverse={slide.reverse} role="group" aria-roledescription="slide"
            aria-label={(index + 1) + " of " + slides.length + ", " + slide.label} aria-hidden={!active}>
            <div className={styles.photo}>
              <img
                src={photoUrl(slide.id, 768)}
                srcSet={loadLargePhoto ? photoWidths.map((width) => `${photoUrl(slide.id, width)} ${width}w`).join(", ") : undefined}
                sizes={loadLargePhoto ? photoSizes : undefined}
                width={3840} height={2160} alt={slide.alt}
                loading={active ? "eager" : "lazy"}
                fetchPriority={active ? "high" : "low"}
              />
            </div>
            <div className={styles.panel}>
              <h2>{slide.title}</h2>
              <p>{slide.lead}</p>
              <a className={styles.cta} href={slide.href} tabIndex={active ? undefined : -1}>{slide.cta}</a>
              <div className={styles.prices}><a href="#membership" tabIndex={active ? undefined : -1}>
                Platform membership <strong>$25/month</strong></a><strong>Patient accounts are free</strong></div>
            </div>
          </article>
        );
      })}
      <nav className={styles.controls} aria-label="Slideshow controls">
        <select className={styles.picker} aria-label="Choose a slide" value={current} onChange={(event) => choose(Number(event.target.value))}>
          {slides.map((slide, index) => <option key={slide.id} value={index}>{index + 1}. {slide.label}</option>)}
        </select>
        <div className={styles.transport}>
          <span className={styles.count} aria-hidden>{current + 1} / {slides.length}</span>
          <button type="button" className={styles.motion} aria-label="Banner motion" aria-pressed={motion}
            disabled={deviceReduced} title={deviceReduced ? "Reduced motion is on in your device settings" : undefined}
            onClick={toggleMotion}>{motion ? "Motion on" : "Motion off"}</button>
          <button type="button" aria-label="Previous slide" onClick={() => choose(current - 1)}><ChevronLeft aria-hidden /></button>
          <button type="button" disabled={!motion} aria-label={motion && auto ? "Pause slideshow" : "Play slideshow"}
            onClick={() => { setAuto(!auto); if (!auto) { setFocus(false); setHover(false); } }}>
            {motion && auto ? <Pause aria-hidden /> : <Play aria-hidden />}
          </button>
          <button type="button" ref={nextButton} aria-label="Next slide" onClick={() => choose(current + 1)}><ChevronRight aria-hidden /></button>
        </div>
        <div className={styles.tabs}>{slides.map((slide, index) =>
          <button key={slide.id} type="button" aria-controls={"audience-" + slide.id}
            aria-current={index === current ? "true" : undefined} onClick={() => choose(index)}>{slide.label}</button>
        )}</div>
      </nav>
      <span className="sr-only" role="status" aria-atomic="true">{announcement}</span>
    </section>
  );
}
