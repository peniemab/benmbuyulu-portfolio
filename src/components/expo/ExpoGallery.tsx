"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  buildRoutes,
  layoutExpo,
  visitFractionFor,
  visitFractionForPiece,
  type ExpoPiece,
  type PlacedPiece,
  type ExpoRoomInfo,
} from "@/components/expo/layout";

// WebGL only runs in the browser.
const ExpoScene = dynamic(() => import("@/components/expo/ExpoScene"), { ssr: false });

type Props = {
  pieces: ExpoPiece[];
  rooms: ExpoRoomInfo[];
  title: string;
  subtitle: string;
  hint: string;
  endLabel: string;
  loadingLabel: string;
  /** Large photo hung on the far wall, visible from the entrance. */
  endSrc?: string;
};

/** Scroll distance of one timeline unit (one work held on screen), in screen heights. */
const UNIT = 0.8;

export function ExpoGallery({ pieces, rooms, title, subtitle, hint, endLabel, loadingLabel, endSrc }: Props) {
  const sectionRef = useRef<HTMLElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const progress = useRef(0);
  const [focus, setFocus] = useState(-1);
  // Room whose doorway the visitor stands at (-1 when none).
  const [door, setDoor] = useState(-1);
  const [stage, setStage] = useState<"start" | "walk" | "end">("start");
  const [active, setActive] = useState(true);
  // Unknown until the browser tells us, so photos are fetched once at the right size.
  const [mobile, setMobile] = useState<boolean | null>(null);
  const [ready, setReady] = useState(false);

  // 0 until the section is measured.
  const [scrollLength, setScrollLength] = useState(0);
  const landed = useRef(false);
  const route = useRef<"visit" | "back">("visit");
  const veilRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  // Work being opened: the camera steps up to it, then its page opens.
  const leaving = useRef(-1);
  const [opening, setOpening] = useState(false);

  const layout = useMemo(() => layoutExpo(pieces), [pieces]);
  const routes = useMemo(() => buildRoutes(layout.placed, layout.endZ, layout.doorways), [layout]);

  useEffect(() => {
    const section = sectionRef.current;
    const frame = frameRef.current;
    if (!section || !frame) return;
    const query = window.matchMedia("(max-width: 767px)");
    const onMedia = () => setMobile(query.matches);
    onMedia();
    query.addEventListener("change", onMedia);

    let length = 6000;
    let lastY = window.scrollY;
    const measure = () => {
      length = frame.clientHeight * UNIT * routes.visit.total;
      setScrollLength(length);
      section.style.height = `${frame.clientHeight + length}px`;
      onScroll();
    };
    const onScroll = () => {
      const stickyTop = parseFloat(getComputedStyle(frame).top) || 0;
      const scrolled = stickyTop - section.getBoundingClientRect().top;
      const fraction = Math.min(1, Math.max(0, scrolled / length));
      // At the top the visit starts; coming back up from the biography, the way back.
      // A jump (menu link) always lands on the visit.
      const jumped = Math.abs(window.scrollY - lastY) > frame.clientHeight * 1.5;
      lastY = window.scrollY;
      if (fraction <= 0.002 || jumped) route.current = "visit";
      else if (fraction >= 0.998) route.current = "back";
      progress.current = fraction;

      const active = route.current === "back" ? routes.back : routes.visit;
      const at = fraction * active.total;
      const first = active.segments[0];
      const end = active.segments[active.segments.length - 1];
      setStage(at < first.to * 0.5 ? "start" : at >= end.from ? "end" : "walk");
      // Stepping through the far wall: the room fades into the biography page.
      const through = Math.min(1, Math.max(0, ((at - end.from) / (end.to - end.from) - 0.45) / 0.55));
      if (veilRef.current) veilRef.current.style.opacity = String(through);
    };
    const visibility = new IntersectionObserver(([entry]) => setActive(entry.isIntersecting));
    visibility.observe(section);
    const resize = new ResizeObserver(measure);
    resize.observe(frame);
    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      query.removeEventListener("change", onMedia);
      visibility.disconnect();
      resize.disconnect();
      window.removeEventListener("scroll", onScroll);
    };
  }, [routes]);

  // Coming back from a work page (/#expo-<id>): once the anchors are in place,
  // go and stand in front of that work.
  useEffect(() => {
    if (landed.current || scrollLength === 0) return;
    landed.current = true;
    const id = decodeURIComponent(window.location.hash.slice(1));
    const target = id ? document.getElementById(id) : null;
    if (target && sectionRef.current?.contains(target)) target.scrollIntoView({ behavior: "instant" });
  }, [scrollLength]);

  const openPiece = (piece: PlacedPiece) => {
    if (!piece.href || leaving.current >= 0) return;
    if (piece.external) {
      window.open(piece.href, "_blank", "noopener,noreferrer");
      return;
    }
    const href = piece.href;
    leaving.current = layout.placed.findIndex((item) => item.id === piece.id);
    setOpening(true);
    window.setTimeout(() => router.push(href), 750);
  };

  const current = focus >= 0 ? layout.placed[focus] : null;
  const currentHref = current && !current.external ? current.href : undefined;

  // Load the page of the work in front of the visitor ahead of time, so it opens at once.
  useEffect(() => {
    if (currentHref) router.prefetch(currentHref);
  }, [currentHref, router]);
  const roomIndex = current?.room ?? null;
  const room = roomIndex !== null ? rooms[roomIndex] : null;
  const doorRoom = door >= 0 ? rooms[door] : null;

  return (
    <section ref={sectionRef} id="top" data-immersive="true" aria-label={title} className="relative">
      {/* Menu targets (Works, In situ, Publications) land at the door of their room. */}
      {rooms.map((info, i) =>
        layout.roomFirst[i] !== undefined ? (
          <span
            key={info.anchor}
            id={info.anchor}
            className="absolute left-0 h-px w-px"
            style={{ top: visitFractionFor(i, layout.roomFirst[i], routes.visit) * scrollLength }}
            aria-hidden
          />
        ) : null,
      )}

      {/* One anchor per work, used by "Back to the exhibition" on a work page. */}
      {layout.placed.map((piece, i) => (
        <span
          key={piece.id}
          id={`expo-${piece.id}`}
          className="absolute left-0 h-px w-px"
          style={{ top: visitFractionForPiece(i, routes.visit) * scrollLength }}
          aria-hidden
        />
      ))}

      <div
        ref={frameRef}
        className="sticky top-0 h-[100svh] overflow-hidden bg-[#efeae2]"
      >
        <div className="absolute inset-0" aria-hidden>
          {mobile !== null ? (
            <ExpoScene
              placed={layout.placed}
              doorways={layout.doorways}
              bounds={layout.bounds}
              rooms={rooms}
              endZ={layout.endZ}
              routes={routes}
              route={route}
              endSrc={endSrc}
              progress={progress}
              onFocusChange={setFocus}
              onOpen={openPiece}
              leaving={leaving}
              onDoorChange={setDoor}
              onDarkChange={(dark) => {
                // Lets the top bar switch to light text in the dark room.
                if (sectionRef.current) sectionRef.current.dataset.dark = String(dark);
                window.dispatchEvent(new Event("scroll"));
              }}
              onReady={() => setReady(true)}
              active={active}
              mobile={mobile}
            />
          ) : null}
        </div>

        {/* Darken the edges while a work is presented, so it alone holds the eye. */}
        <div
          className={`pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_45%,rgba(28,22,16,0.55)_100%)] transition-opacity duration-700 ${
            current ? "opacity-100" : "opacity-0"
          }`}
          aria-hidden
        />

        {/* Entrance title. */}
        <div
          className={`pointer-events-none absolute inset-x-0 top-[22%] text-center transition-all duration-700 ${
            stage === "start" ? "opacity-100" : "-translate-y-6 opacity-0"
          }`}
        >
          <h1 className="font-display-lg text-[clamp(2.6rem,8vw,6rem)] font-semibold leading-[0.92] tracking-tighter text-primary [text-shadow:0_2px_30px_rgba(239,234,226,0.9)]">
            {title}
          </h1>
          <div className="mx-auto mt-5 h-[3px] w-16 bg-[#c4a035]" />
          <p className="mt-4 font-label-caps text-label-caps text-on-surface-variant">{subtitle}</p>
        </div>

        {/* Room we are in. */}
        <div
          className={`pointer-events-none absolute left-margin-mobile top-20 transition-opacity duration-500 md:left-10 md:top-8 ${
            room && stage === "walk" && !doorRoom ? "opacity-100" : "opacity-0"
          } ${current ? "max-md:opacity-0" : ""}`}
        >
          {/* Light text in the dimmed room, dark text elsewhere. */}
          <p className={`font-label-caps text-label-caps ${room?.theme === "dark" ? "text-white/75" : "text-on-surface-variant"}`}>
            {room?.number}
          </p>
          <p className={`font-headline-sm text-headline-sm ${room?.theme === "dark" ? "text-white" : "text-primary"}`}>
            {room?.label}
          </p>
        </div>

        {/* Wall label of the work in front of the visitor. */}
        <div
          aria-live="polite"
          className={`absolute inset-x-margin-mobile bottom-14 transition-all duration-500 md:inset-x-auto md:bottom-16 md:right-10 md:max-w-sm ${
            current ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-3 opacity-0"
          }`}
        >
          {current ? (
            <div className="bg-[#fbfaf7]/92 px-5 py-4 shadow-[0_10px_40px_-15px_rgba(0,0,0,0.35)] backdrop-blur">
              <p className="mb-1 font-label-caps text-label-caps text-on-surface-variant">
                {String(focus + 1).padStart(2, "0")} / {String(layout.placed.length).padStart(2, "0")}
              </p>
              <p className="font-headline-sm text-headline-sm text-primary">{current.title}</p>
              {current.meta ? (
                <p className="mt-0.5 font-body-md text-body-md text-on-surface-variant">{current.meta}</p>
              ) : null}
              {current.href ? (
                current.external ? (
                  <a href={current.href} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block border-b border-primary pb-0.5 font-label-caps text-label-caps text-primary">
                    {current.linkLabel}
                  </a>
                ) : (
                  <Link
                    href={current.href}
                    onClick={(event) => {
                      // Plain click: walk up to the work first (new-tab clicks keep working).
                      if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
                      event.preventDefault();
                      openPiece(current);
                    }}
                    className="mt-2 inline-block border-b border-primary pb-0.5 font-label-caps text-label-caps text-primary">
                    {current.linkLabel}
                  </Link>
                )
              ) : null}
            </div>
          ) : null}
        </div>

        {/* Room text at the doorway, like on a museum wall. */}
        <div
          className={`pointer-events-none absolute inset-x-margin-mobile bottom-14 text-center transition-all duration-700 md:inset-x-0 md:bottom-16 ${
            doorRoom && stage === "walk" ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0"
          }`}
        >
          {doorRoom ? (
            <div className="mx-auto max-w-md bg-[#fbfaf7]/92 px-6 py-5 shadow-[0_10px_40px_-15px_rgba(0,0,0,0.35)] backdrop-blur">
              <p className="font-label-caps text-label-caps text-on-surface-variant">{doorRoom.number}</p>
              <p className="mt-1 font-headline-sm text-headline-sm text-primary">{doorRoom.label}</p>
              {doorRoom.intro ? (
                <p className="mt-2 font-body-md text-body-md text-on-surface-variant">{doorRoom.intro}</p>
              ) : null}
            </div>
          ) : null}
        </div>

        {/* Hints at the start and the end of the visit. */}
        <p
          className={`pointer-events-none absolute inset-x-0 bottom-14 text-center font-label-caps text-label-caps text-on-surface-variant transition-opacity duration-500 ${
            stage === "start" && ready ? "opacity-100" : "opacity-0"
          }`}
        >
          {hint} <span aria-hidden>↓</span>
        </p>
        <p
          className={`pointer-events-none absolute inset-x-0 bottom-14 text-center font-display-lg text-[2rem] tracking-tight text-primary transition-opacity duration-500 ${
            stage === "end" ? "opacity-100" : "opacity-0"
          }`}
        >
          {endLabel} <span aria-hidden>↓</span>
        </p>

        {/* Fades the room into the biography page at the end of the visit. */}
        <div ref={veilRef} className="pointer-events-none absolute inset-0 bg-surface opacity-0" aria-hidden />

        {/* Fades to the wall colour of the work page while stepping up to a work. */}
        <div
          className={`pointer-events-none absolute inset-0 bg-[#efeae2] transition-opacity delay-200 duration-500 ${
            opening ? "opacity-100" : "opacity-0"
          }`}
          aria-hidden
        />

        {/* Veil until the 3D room is ready (photos then appear one by one). */}
        <div
          className={`pointer-events-none absolute inset-0 grid place-items-center bg-[#efeae2] transition-opacity duration-700 ${
            ready ? "opacity-0" : "opacity-100"
          }`}
        >
          <p className="animate-pulse font-label-caps text-label-caps text-on-surface-variant">{loadingLabel}</p>
        </div>
      </div>

      {/* Same works as plain links, for screen readers and search engines. */}
      <ul className="sr-only">
        {layout.placed.map((piece) =>
          piece.href ? (
            <li key={piece.id}>
              <a href={piece.href}>
                {piece.title}, {piece.meta}
              </a>
            </li>
          ) : null,
        )}
      </ul>
    </section>
  );
}
