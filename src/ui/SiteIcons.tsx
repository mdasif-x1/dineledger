// Authored inline SVG icons — zero runtime JS, uniform 1.75 stroke weight,
// authentic Indian FSSAI Veg / Non-Veg / Egg marks (meaning never by color alone).

import type { DietType } from "@/modules/menu";

interface IconProps {
  className?: string;
}

export function PhoneIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z" />
    </svg>
  );
}

export function MapPinIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
      <circle cx="12" cy="10" r="3" />
    </svg>
  );
}

export function MessageIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
    </svg>
  );
}

export function StarIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
    </svg>
  );
}

export function ClockIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" />
      <polyline points="12 7 12 12 15 14" />
    </svg>
  );
}

export function SearchIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="11" cy="11" r="7" />
      <line x1="20" y1="20" x2="16.2" y2="16.2" />
    </svg>
  );
}

/**
 * Authentic FSSAI Veg / Non-Veg / Egg mark:
 * Shape + color + screen-reader label ensures WCAG 2.2 AA compliance (DESIGN.md §8).
 */
export function DietMark({ diet, showLabel = false }: { diet: DietType; showLabel?: boolean }) {
  const meta =
    diet === "veg"
      ? { color: "#15803D", label: "Veg", shape: "circle" as const }
      : diet === "egg"
        ? { color: "#B45309", label: "Egg", shape: "diamond" as const }
        : { color: "#8E1230", label: "Non-veg", shape: "triangle" as const };

  return (
    <span className="inline-flex items-center gap-1.5 shrink-0" title={meta.label}>
      <svg
        width="16"
        height="16"
        viewBox="0 0 16 16"
        role="img"
        aria-label={meta.label}
        className="shrink-0"
      >
        <rect
          x="1"
          y="1"
          width="14"
          height="14"
          rx="2.5"
          fill="#FFFFFF"
          stroke={meta.color}
          strokeWidth="1.5"
        />
        {meta.shape === "circle" && <circle cx="8" cy="8" r="3.5" fill={meta.color} />}
        {meta.shape === "triangle" && <polygon points="8,4 12.2,11.5 3.8,11.5" fill={meta.color} />}
        {meta.shape === "diamond" && <polygon points="8,3.6 12.4,8 8,12.4 3.6,8" fill={meta.color} />}
      </svg>
      {showLabel && (
        <span className="text-xs font-medium text-[var(--color-muted)]">{meta.label}</span>
      )}
    </span>
  );
}
