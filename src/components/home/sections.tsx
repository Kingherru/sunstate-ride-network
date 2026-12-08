import {
  Accessibility, BadgePercent, BedSingle, CalendarPlus, ClipboardCheck, CreditCard, Footprints, GraduationCap, LayoutGrid, Network, Package, Smartphone, Truck, UserPlus, Users,
} from "lucide-react";
import { LINKS } from "@/lib/site-config";
import { btnAction, btnBlue, btnOnBlue } from "./buttons";
import { HomeReveal } from "./HomeReveal";
import { HeroSlider } from "./HeroSlider";
import { publicFeatures } from '@/lib/feature-catalog';
import { Link } from '@tanstack/react-router';
import { DsLink } from '@/components/ds/controls';

export { btnAction as btnPrimary };

/* 1 — Hero */
export function Hero() {
  return (
    <section aria-labelledby="hero-title" className="public-home-hero relative overflow-hidden bg-ds-primary text-ds-on-primary">
      <HomeReveal direction="right" className="public-hero-photo lg:absolute lg:inset-y-0 lg:right-0 lg:w-[55%]">
        <HeroSlider />
      </HomeReveal>
      <div className="public-hero-content relative mfn-container pb-12 pt-4 lg:py-28">
        <HomeReveal direction="left" className="public-hero-copy max-w-2xl lg:max-w-[42%]">
          <p className="ds-label tracking-wide text-ds-accent">FLORIDA PEER-TO-PEER NEMT NETWORK</p>
          <h1 id="hero-title" className="ds-display mt-4 uppercase">FLORIDA NEMT, <span className="text-ds-accent">CONNECTED.</span></h1>
          <p className="ds-body-lg mt-5 text-[1.25rem] opacity-95 sm:text-[1.3125rem]">Request transportation or connect provider-to-provider. MY FLORIDA NEMT brings customers, facilities and independent providers together through one statewide peer network.</p>
          <p className="ds-subheading mt-4">Public booking and provider-to-provider connections—built into the same network.</p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <a href={LINKS.book} className={`${btnAction} home-primary-cta`}><CalendarPlus aria-hidden />Book a Trip</a>
            <a href={LINKS.join} className={`${btnOnBlue} home-primary-cta`}><Network aria-hidden />Join the Provider Network</a>
          </div>
        </HomeReveal>
      </div>
    </section>
  );
}

/* 2 — Combined network and connection section */
const PATHS = [
  { id: "path-public", icon: Users, label: "Customers & Facilities → Providers", t: "Request planned transportation",
    d: "Customers and authorized facility teams submit planned trip needs and connect with participating providers based on the trip, location and availability.",
    cta: { href: LINKS.book, label: "Book a Trip", icon: CalendarPlus, cls: btnAction } },
];
const PROVIDER_ACTIONS = [
  { icon: Users, t: "Organize your drivers", d: "See who’s available, which vehicle they’re driving, and what’s on their schedule." },
  { icon: ClipboardCheck, t: "Dispatch each leg", d: "Assign the pickup to one driver and the return to another. Both stay connected to the same booking." },
  { icon: GraduationCap, t: "Build your team’s skills", d: "Find NEMT training resources your drivers and dispatchers can use." },
  { icon: Smartphone, t: "Book trips on the go", d: "Create a trip from your phone while you’re away from the dispatch desk." },
];
export function NetworkConnect() {
  return (
    <section id="how-it-works" aria-labelledby="connect-title" className="public-connect mfn-section scroll-mt-20 bg-ds-subtle">
      <div className="mfn-container">
        <HomeReveal className="mx-auto max-w-5xl text-center">
          <p className="ds-label text-ds-accent-active">How it works</p>
          <h2 id="connect-title" className="ds-page-title mt-2 uppercase text-ds-primary"><span className="lg:block">ONE FLORIDA NEMT NETWORK.</span> <span className="lg:block">TWO WAYS TO CONNECT.</span></h2>
          <p className="ds-body-lg mx-auto mt-4 max-w-[44rem] text-ds-text-2">MY FLORIDA NEMT connects customers and facilities with participating transportation providers while also giving independent NEMT businesses a practical way to connect with one another.</p>
          <div className="mt-5 flex flex-col items-center gap-3 sm:flex-row sm:justify-center sm:flex-wrap"><Link to="/why-my-florida-nemt" className="ds-label text-ds-link underline underline-offset-4">What MY FLORIDA NEMT is</Link><Link to="/why-my-florida-nemt" hash="five-minute-request" className="ds-label text-ds-link underline underline-offset-4">The about-five-minute request path</Link></div>
        </HomeReveal>
        <div className="mt-10 grid gap-6 md:grid-cols-2">
          {PATHS.map((p) => (
            <HomeReveal key={p.id} direction={p.id === "path-public" ? "left" : "right"} className="h-full">
            <article data-path={p.id} aria-labelledby={p.id} className="public-path-card flex h-full flex-col rounded-ds-lg bg-ds-surface p-7 shadow-ds sm:p-9">
              <p className="ds-label flex items-center gap-2 text-ds-primary"><p.icon className="size-5" aria-hidden />{p.label}</p>
              <h3 id={p.id} className="ds-section-title mt-3 text-ds-primary">{p.t}</h3>
              <p className="ds-body-lg mt-3 flex-1 text-ds-text-2">{p.d}</p>
              <div className="mt-6"><a href={p.cta.href} className={p.cta.cls}><p.cta.icon aria-hidden />{p.cta.label}</a></div>
            </article>
            </HomeReveal>
          ))}
          <HomeReveal direction="right" className="min-w-0 px-2 py-5 sm:px-4 md:py-2">
            <div aria-labelledby="path-p2p">
              <p className="ds-label flex items-center gap-2 text-ds-accent-active"><Network className="size-5" aria-hidden />Provider ↔ Provider</p>
              <h3 id="path-p2p" className="ds-section-title mt-3 text-ds-primary">Give referrals. Receive referrals. Keep your drivers moving.</h3>
              <p className="ds-body-lg mt-4 text-ds-text-2">When your schedule is full, share a trip with another provider. When a driver has an opening, review referrals that fit their route.</p>
              <div className="mt-6 flex flex-col items-stretch gap-3 sm:items-start">
                <DsLink href={LINKS.join} className={`${btnBlue} no-underline whitespace-normal text-center`}><Network aria-hidden />Join the Provider Network</DsLink>
                <DsLink href="#providers" className="ds-label inline-flex min-h-11 items-center justify-center gap-2 sm:justify-start">See How It Works</DsLink>
              </div>
            </div>
          </HomeReveal>
        </div>
        <ul className="mt-10 grid gap-x-10 gap-y-6 border-t border-ds-border pt-7 md:grid-cols-2">
          {PROVIDER_ACTIONS.map((s, i) => (
            <li key={s.t}><HomeReveal delay={i * 85} className="flex items-start gap-3">
              <s.icon className="mt-1 size-6 shrink-0 text-ds-accent-active" strokeWidth={1.8} aria-hidden />
              <div>
                <h3 className="ds-subheading text-ds-primary">{s.t}</h3>
                <p className="ds-body mt-1 text-ds-text-2">{s.d}</p>
              </div>
            </HomeReveal></li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/* Services */
const SERVICES = [
  { n: "Ambulatory", icon: Footprints, d: "For riders who walk on their own or with light help, including door-to-door support." },
  { n: "Wheelchair", icon: Accessibility, d: "Ramp- or lift-equipped vehicles for riders who stay seated in a wheelchair." },
  { n: "Stretcher or specialized", icon: BedSingle, d: "For riders who need to lie flat or need positioning support, never emergencies." },
  { n: "Medical delivery", icon: Package, d: "Time-sensitive pickups and drop-offs of medical items, supplies and paperwork." },
];
export function Services() {
  return (
    <section id="services" aria-labelledby="services-title" className="public-services mfn-section scroll-mt-20 bg-ds-bg">
      <div className="mfn-container grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:items-center lg:gap-16">
        <HomeReveal direction="left" className="public-services-copy text-center lg:text-left">
          <p className="ds-label text-ds-accent-active">Services</p>
          <h2 id="services-title" className="ds-page-title mt-2 uppercase text-ds-primary">TRANSPORTATION NEEDS ARE DIFFERENT. THE STARTING POINT SHOULD BE SIMPLE.</h2>
          <p className="ds-body-lg mt-4 text-ds-text-2">Start with the essential trip details and connect with participating Florida providers for ambulatory, wheelchair, stretcher and medical delivery needs.</p>
          <div className="mt-7"><a href={LINKS.book} className={`${btnAction} home-primary-cta w-full sm:w-auto`}><CalendarPlus aria-hidden />Book a Trip</a></div>
        </HomeReveal>
        <ul className="grid gap-4 sm:grid-cols-2">
          {SERVICES.map((s, i) => (
            <li key={s.n} className="h-full"><HomeReveal delay={i * 85} className="public-service-card grid h-full grid-rows-[auto_auto_1fr] rounded-ds bg-ds-subtle p-6 text-center">
              <span className="mx-auto flex size-14 items-center justify-center rounded-ds-sm bg-ds-surface text-ds-primary"><s.icon className="size-8" aria-hidden /></span>
              <h3 className="ds-subheading mt-4 text-[1.3125rem] uppercase text-ds-primary">{s.n}</h3>
              <p className="ds-body-lg mt-2 text-ds-text-2">{s.d}</p>
            </HomeReveal></li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/* Membership */
export function Membership() {
  const icons = { Trips: CalendarPlus, Schedule: ClipboardCheck, Vehicles: Truck, 'Pricing Rules': CreditCard };
  const benefits = publicFeatures().filter(f => f.name in icons);
  return (
    <section id="membership" aria-labelledby="member-title" className="public-membership mfn-section scroll-mt-20 bg-ds-membership text-ds-primary">
      <HomeReveal className="mfn-container grid gap-10 lg:grid-cols-2 lg:items-center lg:gap-16">
        <div>
          <p className="ds-label flex items-center gap-2 text-ds-accent-active"><Truck className="size-5" aria-hidden />Provider membership</p>
          <h2 id="member-title" className="mt-4 font-heading text-6xl font-bold uppercase leading-none sm:text-7xl">30 DAYS <span className="text-ds-accent">FREE</span></h2>
          <p className="ds-section-title mt-5 uppercase">TRY THE COMPLETE PROVIDER NETWORK FREE FOR 30 DAYS.</p>
          <p className="ds-body mt-5 text-ds-text-2">Provider Membership: <strong>$20/month after the 30-day trial.</strong><br />Referral Network access: optional <strong>$10/month add-on.</strong></p>
          <div className="mt-7"><a href="/create-account?type=provider" className={`${btnAction} home-primary-cta whitespace-nowrap`}><UserPlus aria-hidden />Create Provider Account</a></div>
        </div>
        <div>
          <div className="grid auto-rows-fr gap-4 sm:grid-cols-2">
            {benefits.map(f => { const Icon = icons[f.name as keyof typeof icons]; return <div key={f.name} className="flex h-full min-w-0 items-start gap-3 rounded-ds-sm bg-ds-surface/80 p-5 shadow-ds"><Icon className="mt-1 size-6 shrink-0 text-ds-accent-active" aria-hidden /><div className="min-w-0"><h3 className="ds-subheading text-ds-primary">{f.name === 'Pricing Rules' ? 'Your customer rates' : f.name === 'Vehicles' ? 'Fleet records' : f.name === 'Schedule' ? 'Daily scheduling' : 'Trips & history'}</h3><p className="ds-body mt-2 text-ds-text-2">{f.name === 'Pricing Rules' ? 'Manage your service rates.' : f.name === 'Vehicles' ? 'Keep vehicle details organized.' : f.name === 'Schedule' ? 'Plan drivers and vehicles.' : 'Keep owned trips organized.'}</p></div></div>; })}
          </div>
          <p className="ds-support mt-5 text-ds-text-2">Network usage fees are separate: the sender covers the 2% platform fee and applicable processing costs. </p>
        </div>
      </HomeReveal>
    </section>
  );
}
