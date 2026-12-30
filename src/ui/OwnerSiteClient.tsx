"use client";

import { useMemo, useState, type ChangeEvent, type FormEvent } from "react";
import { validateThemeContrast } from "@/lib/contrast";
import { apiRequest } from "./apiClient";
import { StatusBanner } from "./UtilityShell";

export interface SiteSettingsData {
  name: string;
  tagline: string;
  theme: { preset: "editorial" | "minimal" | "spice"; primary: string; accent: string };
  sections: { offers: boolean; categories: boolean; featured: boolean; story: boolean; gallery: boolean };
  content: { story: string; address: string; mapUrl: string; phone: string; whatsapp: string };
  hours: Array<{ day: number; open: string; close: string; closed?: boolean }>;
  offers: Array<{ title: string; text: string; image?: string; startsOn?: string; endsOn?: string }>;
  reviewUrl: string;
}

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function OwnerSiteClient({ initial }: { initial: SiteSettingsData }) {
  const [form, setForm] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<{ message: string; requestId?: string } | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Signed photo upload state
  const [uploadKind, setUploadKind] = useState<"site" | "menu">("site");
  const [rightsConfirmed, setRightsConfirmed] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadMsg, setUploadMsg] = useState<string | null>(null);

  const liveContrast = useMemo(() => {
    const hex = /^#[0-9a-fA-F]{6}$/;
    if (!hex.test(form.theme.primary.trim()) || !hex.test(form.theme.accent.trim())) {
      return { validHex: false as const, ok: false, failures: ["Enter 6-digit hex colours (e.g. #8E1230)"] };
    }
    const check = validateThemeContrast({
      primary: form.theme.primary.trim(),
      accent: form.theme.accent.trim(),
    });
    return { validHex: true as const, ok: check.ok, failures: check.failures };
  }, [form.theme.primary, form.theme.accent]);

  async function save(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSuccess(null);
    const res = await apiRequest("/api/v1/settings/site", {
      method: "PUT",
      body: {
        name: form.name,
        tagline: form.tagline,
        theme: form.theme,
        sections: form.sections,
        content: form.content,
        hours: form.hours,
        offers: form.offers.map((o) => ({
          title: o.title,
          text: o.text,
          ...(o.image?.trim() ? { image: o.image.trim() } : {}),
          ...(o.startsOn ? { startsOn: o.startsOn } : {}),
          ...(o.endsOn ? { endsOn: o.endsOn } : {}),
        })),
        reviewUrl: form.reviewUrl,
      },
    });
    setSaving(false);
    if (!res.ok) return setError({ message: res.error.message, requestId: res.error.requestId });
    setSuccess("Website settings saved (contrast verified).");
  }

  async function handleFileUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!rightsConfirmed) {
      setError({ message: "Please confirm you have the right to use this photo before uploading." });
      return;
    }
    setUploading(true);
    setError(null);
    setUploadMsg(null);
    const signRes = await apiRequest<{
      cloudName: string;
      apiKey: string;
      timestamp: number;
      folder: string;
      signature: string;
      uploadUrl: string;
    }>("/api/v1/uploads/sign", {
      method: "POST",
      body: { kind: uploadKind, contentType: file.type, bytes: file.size, rightsConfirmed: true },
    });
    if (!signRes.ok) {
      setUploading(false);
      return setError({ message: signRes.error.message, requestId: signRes.error.requestId });
    }
    const fd = new FormData();
    fd.append("file", file);
    fd.append("api_key", signRes.data.apiKey);
    fd.append("timestamp", String(signRes.data.timestamp));
    fd.append("folder", signRes.data.folder);
    fd.append("allowed_formats", "jpg,jpeg,png,webp");
    fd.append("signature", signRes.data.signature);
    try {
      const upRes = await fetch(signRes.data.uploadUrl, { method: "POST", body: fd });
      const upJson = (await upRes.json()) as { public_id?: string };
      if (!upRes.ok || !upJson.public_id) {
        setUploading(false);
        return setError({ message: "Image upload failed on storage provider." });
      }
      const completeRes = await apiRequest("/api/v1/uploads/complete", {
        method: "POST",
        body: {
          kind: uploadKind,
          publicId: upJson.public_id,
          alt: file.name.replace(/\.[^.]+$/, "").slice(0, 140) || "Restaurant photo",
        },
      });
      setUploading(false);
      if (!completeRes.ok) {
        return setError({ message: completeRes.error.message, requestId: completeRes.error.requestId });
      }
      setUploadMsg(`Uploaded & verified: ${upJson.public_id}`);
    } catch {
      setUploading(false);
      setError({ message: "Upload connection error." });
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-xl font-semibold">Website &amp; brand settings</h1>
      {error && <StatusBanner tone="error" message={error.message} requestId={error.requestId} />}
      {success && <StatusBanner tone="success" message={success} />}

      <form onSubmit={save} className="space-y-5 rounded-xl border border-[#E2E8F0] bg-white p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm">
            <span className="font-medium">Restaurant name</span>
            <input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="mt-1 min-h-11 w-full rounded-lg border border-[#CBD5E1] px-3"
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium">Tagline</span>
            <input
              value={form.tagline}
              onChange={(e) => setForm({ ...form, tagline: e.target.value })}
              className="mt-1 min-h-11 w-full rounded-lg border border-[#CBD5E1] px-3"
            />
          </label>
          <label className="block text-sm sm:col-span-2">
            <span className="font-medium">Visual style preset</span>
            <select
              value={form.theme.preset}
              onChange={(e) =>
                setForm({
                  ...form,
                  theme: {
                    ...form.theme,
                    preset: e.target.value as "editorial" | "minimal" | "spice",
                  },
                })
              }
              className="mt-1 min-h-11 w-full rounded-lg border border-[#CBD5E1] bg-white px-3"
            >
              <option value="editorial">Royal Nawabi Heritage (Oxblood, Ivory &amp; Brass)</option>
              <option value="spice">Festive Mithai Pop (Emerald, Pistachio &amp; Saffron)</option>
              <option value="minimal">Dark Culinary Atelier (Charcoal, Alabaster &amp; Gold)</option>
            </select>
          </label>
          <label className="block text-sm">
            <span className="font-medium">Primary colour (WCAG 4.5:1 checked)</span>
            <input
              type="text"
              value={form.theme.primary}
              onChange={(e) => setForm({ ...form, theme: { ...form.theme, primary: e.target.value } })}
              className="mt-1 min-h-11 w-full rounded-lg border border-[#CBD5E1] px-3 font-mono"
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium">Accent colour</span>
            <input
              type="text"
              value={form.theme.accent}
              onChange={(e) => setForm({ ...form, theme: { ...form.theme, accent: e.target.value } })}
              className="mt-1 min-h-11 w-full rounded-lg border border-[#CBD5E1] px-3 font-mono"
            />
          </label>
          <div className="sm:col-span-2 rounded-lg border border-[#E2E8F0] bg-[#FAF4E8] px-3.5 py-2.5 text-xs">
            <span
              className={`inline-flex items-center rounded-full px-2.5 py-0.5 font-semibold ${
                liveContrast.ok
                  ? "bg-[#DCFCE7] text-[#166534]"
                  : "bg-[#FEE2E2] text-[#991B1B]"
              }`}
            >
              {liveContrast.ok ? "WCAG 2.2 AA Contrast: Pass (≥ 4.5:1)" : "Contrast Check Failed"}
            </span>
            {!liveContrast.ok && liveContrast.failures[0] && (
              <p className="mt-1 text-[#991B1B]">{liveContrast.failures[0]}</p>
            )}
          </div>
        </div>

        <fieldset className="space-y-2 border-t border-[#E2E8F0] pt-4">
          <legend className="text-sm font-semibold">Home sections</legend>
          <div className="flex flex-wrap gap-4 text-sm">
            {(["offers", "categories", "featured", "story", "gallery"] as const).map((k) => (
              <label key={k} className="inline-flex min-h-10 items-center gap-2 capitalize">
                <input
                  type="checkbox"
                  checked={form.sections[k]}
                  onChange={(e) =>
                    setForm({ ...form, sections: { ...form.sections, [k]: e.target.checked } })
                  }
                />
                {k}
              </label>
            ))}
          </div>
        </fieldset>

        <div className="grid gap-3 border-t border-[#E2E8F0] pt-4 sm:grid-cols-2">
          <label className="block text-sm sm:col-span-2">
            <span className="font-medium">Kitchen story</span>
            <textarea
              rows={3}
              value={form.content.story}
              onChange={(e) => setForm({ ...form, content: { ...form.content, story: e.target.value } })}
              className="mt-1 w-full rounded-lg border border-[#CBD5E1] p-3 text-sm"
            />
          </label>
          <label className="block text-sm sm:col-span-2">
            <span className="font-medium">Address</span>
            <input
              value={form.content.address}
              onChange={(e) => setForm({ ...form, content: { ...form.content, address: e.target.value } })}
              className="mt-1 min-h-11 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm"
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium">Phone</span>
            <input
              value={form.content.phone}
              onChange={(e) => setForm({ ...form, content: { ...form.content, phone: e.target.value } })}
              className="mt-1 min-h-11 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm"
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium">WhatsApp number</span>
            <input
              value={form.content.whatsapp}
              onChange={(e) => setForm({ ...form, content: { ...form.content, whatsapp: e.target.value } })}
              className="mt-1 min-h-11 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm"
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium">Map URL</span>
            <input
              value={form.content.mapUrl}
              onChange={(e) => setForm({ ...form, content: { ...form.content, mapUrl: e.target.value } })}
              className="mt-1 min-h-11 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm"
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium">Google review URL (public, unfiltered)</span>
            <input
              value={form.reviewUrl}
              onChange={(e) => setForm({ ...form, reviewUrl: e.target.value })}
              className="mt-1 min-h-11 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm"
            />
          </label>
        </div>

        <div className="space-y-2 border-t border-[#E2E8F0] pt-4">
          <h2 className="text-sm font-semibold">Opening hours (IST)</h2>
          {form.hours.map((h, idx) => (
            <div key={h.day} className="flex flex-wrap items-center gap-2 text-xs">
              <span className="w-10 font-medium">{DAY_NAMES[h.day] ?? h.day}</span>
              <input
                type="time"
                value={h.open}
                onChange={(e) =>
                  setForm({
                    ...form,
                    hours: form.hours.map((x, i) => (i === idx ? { ...x, open: e.target.value } : x)),
                  })
                }
                className="min-h-10 rounded border border-[#CBD5E1] px-2"
              />
              <span>to</span>
              <input
                type="time"
                value={h.close}
                onChange={(e) =>
                  setForm({
                    ...form,
                    hours: form.hours.map((x, i) => (i === idx ? { ...x, close: e.target.value } : x)),
                  })
                }
                className="min-h-10 rounded border border-[#CBD5E1] px-2"
              />
              <label className="inline-flex items-center gap-1 ml-2">
                <input
                  type="checkbox"
                  checked={Boolean(h.closed)}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      hours: form.hours.map((x, i) =>
                        i === idx ? { ...x, closed: e.target.checked } : x,
                      ),
                    })
                  }
                />
                Closed
              </label>
            </div>
          ))}
        </div>

        <div className="space-y-3 border-t border-[#E2E8F0] pt-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Offers (max 5 · no auto billing discount)</h2>
            {form.offers.length < 5 && (
              <button
                type="button"
                onClick={() =>
                  setForm({ ...form, offers: [...form.offers, { title: "", text: "" }] })
                }
                className="min-h-10 rounded-lg border border-[#CBD5E1] px-3 text-xs font-medium"
              >
                Add offer
              </button>
            )}
          </div>
          {form.offers.map((offer, idx) => (
            <div key={idx} className="grid gap-2 rounded-lg border border-[#E2E8F0] p-3 sm:grid-cols-2">
              <input
                value={offer.title}
                onChange={(e) =>
                  setForm({
                    ...form,
                    offers: form.offers.map((o, i) => (i === idx ? { ...o, title: e.target.value } : o)),
                  })
                }
                placeholder="Offer title"
                className="min-h-10 rounded border border-[#CBD5E1] px-2.5 text-sm"
              />
              <input
                value={offer.text}
                onChange={(e) =>
                  setForm({
                    ...form,
                    offers: form.offers.map((o, i) => (i === idx ? { ...o, text: e.target.value } : o)),
                  })
                }
                placeholder="Short offer note"
                className="min-h-10 rounded border border-[#CBD5E1] px-2.5 text-sm"
              />
              <input
                type="date"
                value={offer.startsOn ?? ""}
                onChange={(e) =>
                  setForm({
                    ...form,
                    offers: form.offers.map((o, i) => (i === idx ? { ...o, startsOn: e.target.value } : o)),
                  })
                }
                className="min-h-10 rounded border border-[#CBD5E1] px-2.5 text-xs"
              />
              <div className="flex gap-2">
                <input
                  type="date"
                  value={offer.endsOn ?? ""}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      offers: form.offers.map((o, i) => (i === idx ? { ...o, endsOn: e.target.value } : o)),
                    })
                  }
                  className="min-h-10 flex-1 rounded border border-[#CBD5E1] px-2.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() =>
                    setForm({ ...form, offers: form.offers.filter((_, i) => i !== idx) })
                  }
                  className="min-h-10 rounded border border-[#FECACA] px-2.5 text-xs text-[#991B1B]"
                >
                  Remove
                </button>
              </div>
              <input
                value={offer.image ?? ""}
                onChange={(e) =>
                  setForm({
                    ...form,
                    offers: form.offers.map((o, i) => (i === idx ? { ...o, image: e.target.value } : o)),
                  })
                }
                placeholder="Optional offer image publicId (e.g. demo:drinks-desserts)"
                className="min-h-10 rounded border border-[#CBD5E1] px-2.5 text-xs font-mono sm:col-span-2"
              />
            </div>
          ))}
        </div>

        <button
          type="submit"
          disabled={saving}
          className="min-h-12 rounded-lg bg-[#0F172A] px-6 text-sm font-semibold text-white disabled:opacity-60"
        >
          {saving ? "Saving…" : "Save website settings"}
        </button>
      </form>

      {/* Signed Cloudinary upload block */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-3">
        <h2 className="text-base font-semibold">Upload logo or photo (JPEG/PNG/WebP, max 5 MB)</h2>
        <p className="text-xs text-[#475569]">
          Requires Cloudinary credentials configured in the environment.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={uploadKind}
            onChange={(e) => setUploadKind(e.target.value as "site" | "menu")}
            className="min-h-11 rounded-lg border border-[#CBD5E1] px-3 text-sm"
          >
            <option value="site">Site / Logo / Gallery</option>
            <option value="menu">Menu dish photo</option>
          </select>
          <label className="inline-flex min-h-11 items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={rightsConfirmed}
              onChange={(e) => setRightsConfirmed(e.target.checked)}
            />
            I own or have the license to use this photo
          </label>
        </div>
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={uploading}
          onChange={handleFileUpload}
          className="text-sm"
        />
        {uploading && <p className="text-xs text-[#475569]">Uploading and verifying asset…</p>}
        {uploadMsg && <StatusBanner tone="success" message={uploadMsg} />}
      </section>
    </div>
  );
}
