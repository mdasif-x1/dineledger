import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[70dvh] max-w-xl flex-col items-start justify-center px-6 py-16">
      <h1 className="font-display text-3xl font-semibold text-[var(--color-primary)]">
        Page not found
      </h1>
      <p className="mt-3 text-base text-[var(--color-muted)]">
        This page or restaurant address is not available right now. Check the link and try again.
      </p>
      <Link
        href="/"
        className="press-control mt-6 inline-flex min-h-12 items-center rounded-full bg-[var(--color-primary)] px-6 text-sm font-medium text-[var(--color-primary-contrast)]"
      >
        Back to home
      </Link>
    </div>
  );
}
