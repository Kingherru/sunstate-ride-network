import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { HOME_IMAGES } from "@/lib/site-config";
import { cn } from "@/lib/utils";

const SLIDES = [
  { ...HOME_IMAGES.hero, position: "object-[35%_center]" },
  { ...HOME_IMAGES.family, position: "object-center" },
];

export function HeroSlider() {
  const [current, setCurrent] = useState(0);
  const [previous, setPrevious] = useState<number | null>(null);
  const [direction, setDirection] = useState<"next" | "previous">("next");
  const [manualPause, setManualPause] = useState(false);
  const [interactionPause, setInteractionPause] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const touchStart = useRef<number | null>(null);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  const go = useCallback((offset: number) => {
    setPrevious(current);
    setDirection(offset > 0 ? "next" : "previous");
    setCurrent((current + offset + SLIDES.length) % SLIDES.length);
  }, [current]);

  const paused = manualPause || interactionPause || reducedMotion;
  useEffect(() => {
    if (paused) return;
    const timer = window.setTimeout(() => go(1), 7000);
    return () => window.clearTimeout(timer);
  }, [go, paused]);

  return (
    <div
      className="relative h-[calc(100svh-4.75rem)] min-h-[30rem] w-full sm:h-auto sm:min-h-0 sm:aspect-[16/10] lg:aspect-auto lg:h-full"
      role="region"
      aria-roledescription="carousel"
      aria-label="Florida transportation assistance"
      onMouseEnter={() => setInteractionPause(true)}
      onMouseLeave={() => setInteractionPause(false)}
      onFocus={() => setInteractionPause(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setInteractionPause(false);
      }}
      onTouchStart={(event) => { touchStart.current = event.touches[0]?.clientX ?? null; }}
      onTouchEnd={(event) => {
        if (touchStart.current === null) return;
        const distance = (event.changedTouches[0]?.clientX ?? touchStart.current) - touchStart.current;
        touchStart.current = null;
        if (Math.abs(distance) >= 45) go(distance < 0 ? 1 : -1);
      }}
    >
      {SLIDES.map((slide, index) => {
        const active = index === current;
        const outgoing = index === previous;
        return (
          <div
            key={slide.src}
            role="group"
            aria-roledescription="slide"
            aria-label={`${index + 1} of ${SLIDES.length}`}
            aria-hidden={!active}
            className={cn(
              "absolute inset-0 transition-[opacity,transform] duration-700 ease-out motion-reduce:transition-none",
              active && "z-20 translate-x-0 opacity-100",
              !active && "pointer-events-none opacity-0",
              outgoing && (direction === "next" ? "z-10 -translate-x-[3%]" : "z-10 translate-x-[3%]"),
              !active && !outgoing && (direction === "next" ? "translate-x-[3%]" : "-translate-x-[3%]"),
            )}
          >
            <img
              src={slide.src}
              width={slide.w}
              height={slide.h}
              alt={slide.alt}
              loading={index === 0 ? "eager" : "lazy"}
              draggable={false}
              className={cn("h-full w-full object-cover", slide.position)}
            />
          </div>
        );
      })}

      <div aria-hidden className="public-hero-fade absolute inset-y-0 left-0 z-30 w-1/3" />

      <div className="absolute bottom-4 left-1/2 z-40 flex -translate-x-1/2 items-center gap-1 rounded-ds bg-ds-primary/90 p-1 text-ds-on-primary shadow-ds sm:bottom-5">
        <button
          type="button"
          onClick={() => go(-1)}
          aria-label="Previous photo"
          className="flex size-10 items-center justify-center rounded-ds-sm transition-colors hover:bg-ds-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-accent"
        >
          <ChevronLeft className="size-5" aria-hidden />
        </button>
        <div className="flex items-center" aria-label="Choose a photo">
          {SLIDES.map((slide, index) => (
            <button
              key={slide.src}
              type="button"
              onClick={() => {
                if (index === current) return;
                setPrevious(current);
                setDirection(index > current ? "next" : "previous");
                setCurrent(index);
              }}
              aria-label={`Show photo ${index + 1}`}
              aria-current={index === current ? "true" : undefined}
              className="flex size-9 items-center justify-center rounded-ds-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-accent"
            >
              <span aria-hidden className={cn("size-2 rounded-full transition-colors", index === current ? "bg-ds-accent" : "bg-ds-on-primary/45")} />
            </button>
          ))}
        </div>
        {!reducedMotion && (
          <button
            type="button"
            onClick={() => setManualPause((value) => !value)}
            aria-label={manualPause ? "Start automatic slideshow" : "Pause automatic slideshow"}
            className="flex size-10 items-center justify-center rounded-ds-sm transition-colors hover:bg-ds-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-accent"
          >
            {manualPause ? <Play className="size-4" aria-hidden /> : <Pause className="size-4" aria-hidden />}
          </button>
        )}
        <button
          type="button"
          onClick={() => go(1)}
          aria-label="Next photo"
          className="flex size-10 items-center justify-center rounded-ds-sm transition-colors hover:bg-ds-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-accent"
        >
          <ChevronRight className="size-5" aria-hidden />
        </button>
      </div>
    </div>
  );
}
