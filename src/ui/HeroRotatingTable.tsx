"use client";

import Link from "next/link";
import { useState } from "react";
import { formatInr } from "@/lib/money";
import { DietMark } from "@/ui/SiteIcons";

export interface HeroDishItem {
  id: string;
  name: string;
  description: string;
  pricePaise: number;
  diet: "veg" | "egg" | "non-veg";
  imageSrc: string | null;
}

interface HeroRotatingTableProps {
  restaurantName: string;
  tagline: string;
  openLabel: string;
  isOpen: boolean;
  dishes: HeroDishItem[];
  fallbackHeroSrc: string | null;
}

function splitTwoLines(title: string): [string, string] {
  const words = title.trim().split(/\s+/);
  if (words.length <= 1) return [title, ""];
  const mid = Math.ceil(words.length / 2);
  return [words.slice(0, mid).join(" "), words.slice(mid).join(" ")];
}

export function HeroRotatingTable({
  restaurantName,
  tagline,
  openLabel,
  isOpen,
  dishes,
  fallbackHeroSrc,
}: HeroRotatingTableProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const count = dishes.length;
  const activeDish = count > 0 ? dishes[activeIndex % count]! : null;

  const [line1, line2] = activeDish
    ? splitTwoLines(activeDish.name)
    : [restaurantName, "SIGNATURE TABLE"];

  const stepAngle = count > 0 ? 360 / count : 0;
  // Rotate table so active dish sits at the left-front focal position (~180deg)
  const tableRotation = -activeIndex * stepAngle;

  const prev = () => {
    if (count === 0) return;
    setActiveIndex((i) => (i - 1 + count) % count);
  };
  const next = () => {
    if (count === 0) return;
    setActiveIndex((i) => (i + 1) % count);
  };

  return (
    <section
      aria-label="Signature dishes showcase"
      className="relative overflow-hidden bg-gradient-to-br from-[#5c2415] via-[#4a1815] to-[#2d0f0f] text-white"
    >
      <div className="mx-auto max-w-6xl px-4 pt-8 pb-10 sm:px-6 lg:py-14">
        <div className="grid items-center gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-10">
          {/* Left column: eyebrow, 2-line WHITE+GOLD title, description, price+CTA, slider */}
          <div className="relative z-10 min-w-0">
            <div className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#e2e8f0]/80">
              <span className="inline-block h-px w-6 bg-[#fbbf24]" aria-hidden="true" />
              <span>{restaurantName}</span>
            </div>

            <div className="mt-4 flex items-center gap-3 text-[11px] font-bold uppercase tracking-[0.18em] text-[#fbbf24]">
              <span className="tabular-nums">
                {String(activeIndex + 1).padStart(2, "0")} / {String(Math.max(1, count)).padStart(2, "0")}
              </span>
              <span className="inline-block h-px w-6 bg-white/30" aria-hidden="true" />
              <span className="text-white/80">Signature Selection</span>
            </div>

            <h1 className="font-display mt-2 h-[108px] sm:h-[132px] lg:h-[154px] text-[clamp(44px,6.5vw,76px)] uppercase leading-[0.94] tracking-tight overflow-hidden">
              <span className="block truncate text-white">{line1}</span>
              <span className="block truncate text-[#fbbf24]">{line2 || "\u00A0"}</span>
            </h1>

            <p className="mt-3 max-w-[44ch] h-[48px] sm:h-[52px] text-sm sm:text-base leading-relaxed text-[#e2e8f0]/90 line-clamp-2">
              {activeDish?.description || tagline}
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-4">
              {activeDish && (
                <div className="flex items-center gap-2.5">
                  <DietMark diet={activeDish.diet} />
                  <span className="font-display text-3xl sm:text-4xl text-white tabular-nums">
                    {formatInr(activeDish.pricePaise)}
                  </span>
                </div>
              )}
              <Link
                href="/menu"
                className="inline-flex min-h-11 items-center rounded-full bg-white px-6 text-[11px] font-bold uppercase tracking-[0.12em] text-[#0f172a] shadow-lg transition hover:bg-[#fbbf24]"
              >
                View the dish &rarr;
              </Link>
            </div>

            {count > 1 && (
              <div className="mt-7 flex flex-col gap-3">
                <div className="flex items-center gap-3 max-w-xs">
                  <button
                    type="button"
                    onClick={prev}
                    aria-label="Previous dish"
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/25 text-white transition hover:border-[#fbbf24] hover:text-[#fbbf24]"
                  >
                    &larr;
                  </button>
                  <div className="flex flex-1 items-center gap-1.5" aria-hidden="true">
                    {dishes.map((d, idx) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => setActiveIndex(idx)}
                        aria-label={`Select ${d.name}`}
                        className={`h-0.5 flex-1 rounded-full transition-all ${
                          idx === activeIndex ? "bg-[#fbbf24]" : "bg-white/25 hover:bg-white/50"
                        }`}
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={next}
                    aria-label="Next dish"
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/25 text-white transition hover:border-[#fbbf24] hover:text-[#fbbf24]"
                  >
                    &rarr;
                  </button>
                </div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/60">
                  Tap a dish or arrow to rotate the table
                </p>
              </div>
            )}
          </div>

          {/* Right column: Fixed-dimension rotating linen table */}
          <div className="relative flex items-center justify-center lg:justify-end">
            <div className="relative aspect-square w-[310px] sm:w-[420px] lg:w-[520px] shrink-0 lg:-mr-20">
              {/* Rotating linen disc */}
              <div
                className="relative h-full w-full rounded-full border-[8px] border-[#3f1414] bg-[#efe5d5] shadow-[0_24px_64px_rgba(0,0,0,0.45)] transition-transform duration-700 ease-out"
                style={{ transform: `rotate(${tableRotation}deg)` }}
              >
                <div className="absolute inset-6 rounded-full border border-[#d6c7b2]" aria-hidden="true" />
                <div className="absolute inset-20 rounded-full border border-[#d6c7b2]/70" aria-hidden="true" />

                {/* Dishes placed around the rim */}
                {dishes.map((dish, idx) => {
                  const angleDeg = 180 + idx * stepAngle;
                  const rad = (angleDeg * Math.PI) / 180;
                  const radiusPct = 33;
                  const leftPct = 50 + radiusPct * Math.cos(rad);
                  const topPct = 50 + radiusPct * Math.sin(rad);
                  const isActive = idx === activeIndex;
                  const imgUrl = dish.imageSrc ?? fallbackHeroSrc;

                  return (
                    <button
                      key={dish.id}
                      type="button"
                      onClick={() => setActiveIndex(idx)}
                      aria-label={dish.name}
                      style={{
                        left: `${leftPct}%`,
                        top: `${topPct}%`,
                        transform: `translate(-50%, -50%) rotate(${-tableRotation}deg)`,
                      }}
                      className={`absolute h-[30%] w-[30%] rounded-full border-4 transition-all duration-500 overflow-hidden bg-[#2d0f0f] ${
                        isActive
                          ? "z-20 scale-110 border-[#ea580c] ring-4 ring-[#ea580c]/35 shadow-2xl"
                          : "z-10 border-white/90 shadow-lg hover:scale-105"
                      }`}
                    >
                      {imgUrl ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={imgUrl}
                          alt={dish.name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <span className="flex h-full w-full items-center justify-center p-2 text-center font-display text-xs uppercase text-white">
                          {dish.name}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Stationary OPEN NOW pill in bottom-right */}
              <div className="absolute bottom-3 right-3 sm:bottom-5 sm:right-6 lg:right-24 z-30 rounded-full bg-[#1e1b18]/90 px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-white shadow-lg backdrop-blur-xs">
                <span
                  className={`mr-1.5 inline-block h-2 w-2 rounded-full ${
                    isOpen ? "bg-[#fbbf24]" : "bg-white/50"
                  }`}
                  aria-hidden="true"
                />
                {openLabel}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Full-bleed crimson marquee ticker */}
      <div className="w-full overflow-hidden border-t border-[#991b1b] bg-[#b91c1c] py-2.5 text-[11px] font-bold uppercase tracking-[0.18em] text-white">
        <div className="animate-marquee flex items-center gap-8 whitespace-nowrap">
          <span>&#10022; {restaurantName}</span>
          <span>&#10022; {openLabel}</span>
          <span>&#10022; Freshly Prepared Daily</span>
          <span>&#10022; Scan Table QR to Order</span>
          <span>&#10022; {restaurantName}</span>
          <span>&#10022; {openLabel}</span>
          <span>&#10022; Freshly Prepared Daily</span>
          <span>&#10022; Scan Table QR to Order</span>
        </div>
      </div>
    </section>
  );
}
