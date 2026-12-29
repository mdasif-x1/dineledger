"use client";

import { useEffect, useMemo, useState } from "react";
import type { DietType } from "@/modules/menu/schema";

export interface PublicMenuCategoryView {
  id: string;
  name: string;
  items: Array<{
    id: string;
    name: string;
    description: string;
    priceFormatted: string;
    diet: DietType;
    imgSrc: string | null;
    imgSrcSet: string | null;
    imgAlt: string;
  }>;
}

function DietBadgeClient({ diet }: { diet: DietType }) {
  const color = diet === "veg" ? "#15803D" : diet === "egg" ? "#B45309" : "#8E1230";
  const label = diet === "veg" ? "Veg" : diet === "egg" ? "Egg" : "Non-veg";
  return (
    <span className="inline-flex shrink-0" title={label}>
      <svg width="16" height="16" viewBox="0 0 16 16" role="img" aria-label={label}>
        <rect x="1" y="1" width="14" height="14" rx="2.5" fill="#FFFFFF" stroke={color} strokeWidth="1.5" />
        {diet === "veg" && <circle cx="8" cy="8" r="3.5" fill={color} />}
        {diet === "non-veg" && <polygon points="8,4 12.2,11.5 3.8,11.5" fill={color} />}
        {diet === "egg" && <polygon points="8,3.6 12.4,8 8,12.4 3.6,8" fill={color} />}
      </svg>
    </span>
  );
}

/**
 * Progressive-enhancement menu filter (sticky category chips, debounced 300 ms
 * search, veg/non-veg/egg toggle). All items remain SSR-visible with JS off.
 */
export function MenuBrowser({ categories }: { categories: PublicMenuCategoryView[] }) {
  const [rawQuery, setRawQuery] = useState("");
  const [query, setQuery] = useState("");
  const [dietFilter, setDietFilter] = useState<"all" | DietType>("all");

  useEffect(() => {
    const timer = setTimeout(() => setQuery(rawQuery.trim().toLowerCase()), 300);
    return () => clearTimeout(timer);
  }, [rawQuery]);

  const filtered = useMemo(() => {
    return categories
      .map((cat) => ({
        ...cat,
        items: cat.items.filter((item) => {
          if (dietFilter !== "all" && item.diet !== dietFilter) return false;
          if (!query) return true;
          return (
            item.name.toLowerCase().includes(query) ||
            item.description.toLowerCase().includes(query) ||
            cat.name.toLowerCase().includes(query)
          );
        }),
      }))
      .filter((cat) => cat.items.length > 0);
  }, [categories, query, dietFilter]);

  return (
    <div>
      {/* Search & diet filter bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <label htmlFor="menu-search" className="sr-only">
            Search menu dishes
          </label>
          <input
            id="menu-search"
            type="search"
            value={rawQuery}
            onChange={(e) => setRawQuery(e.target.value)}
            placeholder="Search dishes..."
            className="min-h-12 w-full rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-4 text-base text-[var(--color-text)] placeholder:text-[var(--color-muted)]"
          />
        </div>

        <div className="flex flex-wrap gap-2" role="group" aria-label="Dietary filter">
          {(["all", "veg", "egg", "non-veg"] as const).map((opt) => {
            const active = dietFilter === opt;
            const label =
              opt === "all" ? "All" : opt === "veg" ? "Veg" : opt === "egg" ? "Egg" : "Non-veg";
            return (
              <button
                key={opt}
                type="button"
                aria-pressed={active}
                onClick={() => setDietFilter(opt)}
                className={`press-control min-h-12 rounded-full border px-4 text-sm font-medium ${
                  active
                    ? "border-[var(--color-primary)] bg-[var(--color-primary)] text-[var(--color-primary-contrast)]"
                    : "border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)]"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Sticky category jump chips */}
      {categories.length > 1 && (
        <nav
          aria-label="Menu categories"
          className="sticky top-14 z-20 -mx-4 mt-4 border-b border-[var(--color-border)] bg-[var(--color-bg)] px-4 py-2 sm:-mx-6 sm:px-6"
        >
          <div className="snap-row">
            {categories.map((cat) => (
              <a
                key={cat.id}
                href={`#cat-${cat.id}`}
                className="snap-item inline-flex min-h-10 items-center rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-4 text-sm font-medium text-[var(--color-text)] hover:border-[var(--color-primary)]"
              >
                {cat.name}
              </a>
            ))}
          </div>
        </nav>
      )}

      {/* Results */}
      {filtered.length === 0 ? (
        <div className="mt-10 rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surface)] p-8 text-center">
          <p className="font-display text-xl font-semibold text-[var(--color-text)]">
            No matching dishes
          </p>
          <p className="mt-1 text-sm text-[var(--color-muted)]">
            Try another search word or clear your dietary filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setRawQuery("");
              setQuery("");
              setDietFilter("all");
            }}
            className="press-control mt-5 inline-flex min-h-12 items-center rounded-full bg-[var(--color-primary)] px-6 text-sm font-medium text-[var(--color-primary-contrast)]"
          >
            Show full menu
          </button>
        </div>
      ) : (
        <div className="mt-8 space-y-10">
          {filtered.map((cat) => (
            <section
              key={cat.id}
              id={`cat-${cat.id}`}
              aria-labelledby={`cat-heading-${cat.id}`}
              className="double-frame scroll-mt-32 menu-section-cv rounded-[16px] bg-[var(--color-surface)] p-5 sm:p-7"
            >
              <div className="flex items-baseline justify-between gap-2 pb-3 border-b border-[var(--color-border)]">
                <h2
                  id={`cat-heading-${cat.id}`}
                  className="font-display text-2xl sm:text-3xl font-semibold text-[var(--color-primary)]"
                >
                  {cat.name}
                </h2>
                <span className="text-xs font-medium text-[var(--color-muted)] tabular-nums">
                  {cat.items.length} item{cat.items.length === 1 ? "" : "s"}
                </span>
              </div>
              <ul className="divide-y divide-[var(--color-border)]">
                {cat.items.map((item) => (
                  <li key={item.id} id={`item-${item.id}`} className="scroll-mt-32 py-4 flex gap-4 items-start">
                    {item.imgSrc && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={item.imgSrc}
                        srcSet={item.imgSrcSet ?? undefined}
                        sizes="88px"
                        alt={item.imgAlt}
                        width={88}
                        height={88}
                        loading="lazy"
                        className="h-20 w-20 sm:h-22 sm:w-22 rounded-xl object-cover shrink-0 bg-[var(--color-surface-warm)] border border-[var(--color-border)]"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2 sm:items-baseline">
                        <div className="flex items-start gap-2 min-w-0">
                          <span className="mt-1 shrink-0">
                            <DietBadgeClient diet={item.diet} />
                          </span>
                          <h3 className="text-base font-semibold text-[var(--color-text)] leading-snug">
                            {item.name}
                          </h3>
                        </div>
                        <span className="menu-leader" aria-hidden="true" />
                        <span className="tabular-nums text-base font-semibold text-[var(--color-primary)] shrink-0">
                          {item.priceFormatted}
                        </span>
                      </div>
                      {item.description && (
                        <p className="mt-1 text-sm text-[var(--color-muted)] leading-relaxed max-w-[65ch]">
                          {item.description}
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
