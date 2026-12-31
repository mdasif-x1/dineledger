import Link from "next/link";

export default function NotFound() {
  return (
    <div className="min-h-dvh bg-[#faf6ef] flex items-center justify-center px-6 py-16">
      <div className="max-w-md w-full rounded-3xl bg-gradient-to-br from-[#4a1815] via-[#3a1212] to-[#240b0b] p-8 sm:p-10 text-white ring-1 ring-[#fbbf24]/35 shadow-2xl">
        <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#fbbf24]">404</p>
        <h1 className="mt-1.5 text-3xl sm:text-4xl font-bold tracking-tight text-white">
          Page not found
        </h1>
        <p className="mt-3 text-sm text-white/80 leading-relaxed">
          This page or restaurant address is not available right now. Check the link and try again.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex min-h-11 items-center rounded-full bg-[#fbbf24] px-6 text-xs font-bold uppercase tracking-wider text-[#0f172a] shadow hover:bg-white transition"
        >
          Back to home &rarr;
        </Link>
      </div>
    </div>
  );
}
