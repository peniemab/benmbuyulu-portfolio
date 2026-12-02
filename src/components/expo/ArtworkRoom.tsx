"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef } from "react";
import type { Dictionary } from "@/i18n/dictionaries/fr";

export type ArtworkRoomData = {
  /** Used to come back in front of this work in the 3D exhibition. */
  id: string;
  title: string;
  year: number;
  category: "PAINTING" | "SCULPTURE";
  /** e.g. "Huile sur toile" ("" when not filled in). */
  technique: string;
  dimensions: string;
  description: string;
  /** Main photo first, then the other views. */
  photos: string[];
  previous: { slug: string; title: string } | null;
  next: { slug: string; title: string } | null;
};

type Props = {
  artwork: ArtworkRoomData;
  labels: Dictionary["artwork"];
  galleryLabels: Dictionary["gallery"];
  /** Where the previous / next work pages live. */
  basePath: string;
};

/**
 * The warm light falling from a ceiling spot, as in the 3D exhibition.
 * Its horizontal position comes from the `--spot-x` CSS variable (default: centre).
 */
function SpotLight() {
  return (
    <>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_42%_78%_at_var(--spot-x,50%)_0%,rgba(255,231,194,0.85),rgba(255,231,194,0)_72%)]"
      />
      <div
        aria-hidden
        className="absolute left-[var(--spot-x,50%)] top-0 h-4 w-9 -translate-x-1/2 rounded-b-md bg-[#1d1a17]"
      />
    </>
  );
}

/**
 * Work page in the exhibition style: the work alone on its wall under a
 * spot, its label, then the text and the other views as the visitor scrolls.
 */
export function ArtworkRoom({ artwork, labels, galleryLabels, basePath }: Props) {
  const root = useRef<HTMLElement>(null);
  const medium = artwork.category === "SCULPTURE" ? galleryLabels.sculpture : galleryLabels.painting;
  const [main, ...views] = artwork.photos;
  const backHref = `/#expo-${artwork.id}`;

  // Blocks rise into view as they are reached.
  useEffect(() => {
    const blocks = root.current?.querySelectorAll<HTMLElement>(".room-reveal") ?? [];
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.setAttribute("data-shown", "");
          observer.unobserve(entry.target);
        }
      },
      { threshold: 0.15 },
    );
    blocks.forEach((block) => observer.observe(block));
    return () => observer.disconnect();
  }, []);

  return (
    <article ref={root}>
      {/* The work alone on its wall. */}
      <section className="relative flex min-h-[calc(100svh-57px)] flex-col overflow-hidden bg-[#efeae2] md:min-h-svh md:[--spot-x:calc((100%_-_22rem)/2_+_1.25rem)] lg:[--spot-x:calc((100%_-_24rem)/2_+_1.25rem)]">
        <SpotLight />
        {/* Floor and skirting board. */}
        <div
          aria-hidden
          className="absolute inset-x-0 bottom-0 h-[14%] border-t-[5px] border-[#3a332c] bg-gradient-to-b from-[#d6c9b6] to-[#c4b59f]"
        />

        <Link
          href={backHref}
          className="relative z-10 mx-margin-mobile mt-6 inline-flex w-fit items-center gap-2 font-label-caps text-label-caps text-on-surface-variant transition-colors duration-300 hover:text-primary md:mx-10"
        >
          <span aria-hidden>←</span>
          {labels.backToExpo}
        </Link>

        <div className="relative z-10 flex flex-1 flex-col items-center justify-center gap-8 px-margin-mobile pb-[16%] pt-6 md:pb-[9%] md:pr-[22rem] md:pl-10 lg:pr-[24rem]">
          <div className="enter-work bg-[#1d1a17] p-[6px] shadow-[0_40px_70px_-25px_rgba(40,28,16,0.6)]">
            <div className="bg-[#fbfaf7] p-3 md:p-4">
              <Image
                src={main}
                alt={artwork.title}
                width={1200}
                height={1500}
                priority
                sizes="(max-width: 768px) 85vw, 45vw"
                className="block h-auto max-h-[52svh] w-auto max-w-full md:max-h-[66svh]"
              />
            </div>
          </div>

          {/* Wall label. */}
          <div className="w-full max-w-sm bg-[#fbfaf7]/95 px-5 py-4 shadow-[0_10px_40px_-15px_rgba(0,0,0,0.35)] md:absolute md:bottom-[18%] md:right-10 md:w-80">
            <p className="font-label-caps text-label-caps text-on-surface-variant">
              {medium} · {artwork.year}
            </p>
            <h1 className="mt-1 font-headline-sm text-[1.6rem] leading-tight text-primary">{artwork.title}</h1>
            {artwork.technique ? (
              <p className="mt-1 font-body-md text-body-md text-primary">{artwork.technique}</p>
            ) : null}
            {artwork.dimensions ? (
              <p className="mt-1 font-body-md text-body-md text-on-surface-variant">{artwork.dimensions}</p>
            ) : null}
          </div>
        </div>
      </section>

      {/* The text, like the panel next to a work. */}
      <section className="bg-surface px-margin-mobile py-20 md:px-10 md:py-28 lg:px-14">
        <div className="room-reveal mx-auto max-w-2xl">
          <p className="font-label-caps text-label-caps text-on-surface-variant">{labels.about}</p>
          <div className="mt-3 h-[3px] w-12 bg-[#c4a035]" />
          {artwork.description ? (
            <p className="mt-8 whitespace-pre-line font-body-lg text-body-lg text-primary">{artwork.description}</p>
          ) : null}
          <dl className="mt-10 grid grid-cols-2 gap-6 border-t border-outline-variant pt-6 md:grid-cols-3">
            <div>
              <dt className="font-label-caps text-label-caps text-on-surface-variant">{labels.year}</dt>
              <dd className="mt-1 font-body-md text-body-md text-primary">{artwork.year}</dd>
            </div>
            <div>
              <dt className="font-label-caps text-label-caps text-on-surface-variant">{labels.kind}</dt>
              <dd className="mt-1 font-body-md text-body-md text-primary">{medium}</dd>
            </div>
            {artwork.technique ? (
              <div>
                <dt className="font-label-caps text-label-caps text-on-surface-variant">{labels.medium}</dt>
                <dd className="mt-1 font-body-md text-body-md text-primary">{artwork.technique}</dd>
              </div>
            ) : null}
            {artwork.dimensions ? (
              <div>
                <dt className="font-label-caps text-label-caps text-on-surface-variant">{labels.dimensions}</dt>
                <dd className="mt-1 font-body-md text-body-md text-primary">{artwork.dimensions}</dd>
              </div>
            ) : null}
          </dl>
        </div>
      </section>

      {/* Other views, one by one, as if walking around the work. */}
      {views.map((src, i) => (
        <section
          key={`${i}-${src}`}
          className={`relative flex justify-center overflow-hidden bg-[#efeae2] px-margin-mobile py-20 md:px-10 md:py-24 ${
            i % 2 === 0
              ? "md:justify-start md:[--spot-x:calc(2.5rem_+_min(36rem,_100%_-_5rem)/2)]"
              : "md:justify-end md:[--spot-x:calc(100%_-_2.5rem_-_min(36rem,_100%_-_5rem)/2)]"
          }`}
        >
          <SpotLight />
          <figure className="room-reveal relative z-10 w-full max-w-xl">
            {/* The frame hugs the photo, centred under the spot. */}
            <div className="mx-auto w-fit max-w-full bg-[#1d1a17] p-[5px] shadow-[0_30px_60px_-25px_rgba(40,28,16,0.55)]">
              <Image
                src={src}
                alt={`${artwork.title} (${i + 2}/${artwork.photos.length})`}
                width={1200}
                height={1500}
                sizes="(max-width: 768px) 90vw, 36rem"
                className="block h-auto max-h-[72svh] w-auto max-w-full"
              />
            </div>
            <figcaption className="mt-3 text-center font-label-caps text-label-caps text-on-surface-variant">
              {labels.view} {i + 2} / {artwork.photos.length}
            </figcaption>
          </figure>
        </section>
      ))}

      {/* Next rooms: the previous and next works, and the way back. */}
      <nav className="bg-surface px-margin-mobile py-16 md:px-10 lg:px-14">
        <div className="room-reveal grid gap-4 md:grid-cols-2">
          {artwork.previous ? (
            <Link
              href={`${basePath}/${artwork.previous.slug}`}
              className="group border border-outline-variant px-6 py-5 transition-colors duration-300 hover:border-primary"
            >
              <p className="font-label-caps text-label-caps text-on-surface-variant">← {labels.previousWork}</p>
              <p className="mt-1 font-headline-sm text-[1.15rem] text-primary">{artwork.previous.title}</p>
            </Link>
          ) : (
            <span className="hidden md:block" />
          )}
          {artwork.next ? (
            <Link
              href={`${basePath}/${artwork.next.slug}`}
              className="group border border-outline-variant px-6 py-5 text-right transition-colors duration-300 hover:border-primary"
            >
              <p className="font-label-caps text-label-caps text-on-surface-variant">{labels.nextWork} →</p>
              <p className="mt-1 font-headline-sm text-[1.15rem] text-primary">{artwork.next.title}</p>
            </Link>
          ) : null}
        </div>
        <div className="mt-12 text-center">
          <Link
            href={backHref}
            className="inline-block bg-primary px-8 py-4 font-label-caps text-label-caps text-on-primary transition-opacity duration-300 hover:opacity-85"
          >
            {labels.backToExpo}
          </Link>
        </div>
      </nav>
    </article>
  );
}
