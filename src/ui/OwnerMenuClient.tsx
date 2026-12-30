"use client";

import { useState } from "react";
import { apiRequest, formatRupeesFromPaise } from "./apiClient";
import { StatusBanner } from "./UtilityShell";

export interface OwnerCategory {
  id: string;
  name: string;
  sort: number;
  archived: boolean;
}

export interface OwnerMenuItem {
  id: string;
  categoryId: string;
  name: string;
  description: string;
  pricePaise: number;
  diet: "veg" | "non-veg" | "egg";
  featured: boolean;
  available: boolean;
  archived: boolean;
  sort: number;
}

interface BulkRowPreview {
  lineNumber: number;
  category: string;
  item: string;
  pricePaise: number | null;
  diet: "veg" | "non-veg" | "egg" | null;
  description: string;
  status: "ready" | "needs_diet" | "error";
  errors: string[];
  warnings: string[];
}

interface RawBulkInputRow {
  category: string;
  item: string;
  price: string;
  diet: string;
  description: string;
}

interface BulkPreviewResp {
  mode: "preview";
  rows: BulkRowPreview[];
  summary: {
    total: number;
    ready: number;
    needsDiet: number;
    errors: number;
    warnings: number;
    newCategories: string[];
  };
}

function parseBulkTextClient(text: string): RawBulkInputRow[] {
  const lines = text
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const out: RawBulkInputRow[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const delim = line.includes("\t") ? "\t" : ",";
    const cols = line.split(delim).map((c) => c.trim().replace(/^"|"$/g, ""));
    if (
      i === 0 &&
      /^(category|section)$/i.test(cols[0] ?? "") &&
      /^(item|dish|name)$/i.test(cols[1] ?? "")
    ) {
      continue;
    }
    out.push({
      category: cols[0] ?? "",
      item: cols[1] ?? "",
      price: cols[2] ?? "",
      diet: cols[3] ?? "",
      description: cols[4] ?? "",
    });
  }
  return out;
}

export function OwnerMenuClient(props: {
  initialCategories: OwnerCategory[];
  initialItems: OwnerMenuItem[];
}) {
  const [tab, setTab] = useState<"items" | "categories" | "bulk">("items");
  const [categories, setCategories] = useState(props.initialCategories);
  const [items, setItems] = useState(props.initialItems);
  const [error, setError] = useState<{ message: string; requestId?: string } | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Category state
  const [newCatName, setNewCatName] = useState("");
  const [renameMap, setRenameMap] = useState<Record<string, string>>({});

  // Item quick-add state
  const [itemCat, setItemCat] = useState(props.initialCategories.find((c) => !c.archived)?.id ?? "");
  const [itemName, setItemName] = useState("");
  const [itemPrice, setItemPrice] = useState("");
  const [itemDiet, setItemDiet] = useState<"veg" | "non-veg" | "egg">("veg");
  const [itemDesc, setItemDesc] = useState("");
  const [priceEditId, setPriceEditId] = useState<string | null>(null);
  const [priceDraft, setPriceDraft] = useState("");
  const [photoEditId, setPhotoEditId] = useState<string | null>(null);
  const [photoDraft, setPhotoDraft] = useState("");

  // Bulk paste state
  const [bulkText, setBulkText] = useState("");
  const [bulkRawRows, setBulkRawRows] = useState<RawBulkInputRow[]>([]);
  const [bulkPreview, setBulkPreview] = useState<BulkPreviewResp | null>(null);
  const [dietOverrides, setDietOverrides] = useState<Record<number, "veg" | "non-veg" | "egg">>({});
  const [excludedRows, setExcludedRows] = useState<Record<number, boolean>>({});

  const activeCategories = categories.filter((c) => !c.archived).sort((a, b) => a.sort - b.sort);

  async function refresh() {
    const [cRes, iRes] = await Promise.all([
      apiRequest<{ categories: OwnerCategory[] }>("/api/v1/menu/categories"),
      apiRequest<{ items: OwnerMenuItem[] }>("/api/v1/menu/items?limit=100"),
    ]);
    if (cRes.ok) setCategories(cRes.data.categories);
    if (iRes.ok) setItems(iRes.data.items);
  }

  async function createCat() {
    if (!newCatName.trim()) return;
    setBusy(true);
    setError(null);
    setSuccess(null);
    const res = await apiRequest<{ category: OwnerCategory }>("/api/v1/menu/categories", {
      method: "POST",
      body: { name: newCatName.trim() },
    });
    setBusy(false);
    if (!res.ok) return setError({ message: res.error.message, requestId: res.error.requestId });
    setNewCatName("");
    setSuccess(`Added category "${res.data.category.name}".`);
    if (!itemCat) setItemCat(res.data.category.id);
    await refresh();
  }

  async function renameCat(cat: OwnerCategory) {
    const next = (renameMap[cat.id] ?? cat.name).trim();
    if (!next || next === cat.name) return;
    setError(null);
    const res = await apiRequest(`/api/v1/menu/categories/${cat.id}`, {
      method: "PATCH",
      body: { name: next },
    });
    if (!res.ok) return setError({ message: res.error.message, requestId: res.error.requestId });
    setSuccess(`Renamed to "${next}".`);
    await refresh();
  }

  async function moveCat(idx: number, dir: -1 | 1) {
    const targetIdx = idx + dir;
    const a = activeCategories[idx];
    const b = activeCategories[targetIdx];
    if (!a || !b) return;
    setError(null);
    await Promise.all([
      apiRequest(`/api/v1/menu/categories/${a.id}`, { method: "PATCH", body: { sort: b.sort } }),
      apiRequest(`/api/v1/menu/categories/${b.id}`, { method: "PATCH", body: { sort: a.sort } }),
    ]);
    await refresh();
  }

  async function addItem() {
    const num = Number(itemPrice);
    if (!itemCat || !itemName.trim() || !Number.isFinite(num) || num <= 0) {
      return setError({ message: "Select a category, dish name, and valid price in rupees." });
    }
    setBusy(true);
    setError(null);
    setSuccess(null);
    const res = await apiRequest<{ item: OwnerMenuItem }>("/api/v1/menu/items", {
      method: "POST",
      body: {
        categoryId: itemCat,
        name: itemName.trim(),
        pricePaise: Math.round(num * 100),
        diet: itemDiet,
        description: itemDesc.trim(),
      },
    });
    setBusy(false);
    if (!res.ok) return setError({ message: res.error.message, requestId: res.error.requestId });
    setItemName("");
    setItemPrice("");
    setItemDesc("");
    setSuccess(`Added "${res.data.item.name}".`);
    await refresh();
  }

  async function toggleAvailable(item: OwnerMenuItem) {
    setError(null);
    const res = await apiRequest(`/api/v1/menu/items/${item.id}`, {
      method: "PATCH",
      body: { available: !item.available },
    });
    if (!res.ok) return setError({ message: res.error.message, requestId: res.error.requestId });
    setItems((prev) => prev.map((x) => (x.id === item.id ? { ...x, available: !x.available } : x)));
  }

  async function toggleFeatured(item: OwnerMenuItem) {
    setError(null);
    const res = await apiRequest(`/api/v1/menu/items/${item.id}`, {
      method: "PATCH",
      body: { featured: !item.featured },
    });
    if (!res.ok) return setError({ message: res.error.message, requestId: res.error.requestId });
    setItems((prev) => prev.map((x) => (x.id === item.id ? { ...x, featured: !x.featured } : x)));
  }

  async function saveInlinePrice(item: OwnerMenuItem) {
    const num = Number(priceDraft);
    if (!Number.isFinite(num) || num <= 0) return setError({ message: "Enter a valid rupee price." });
    setError(null);
    const paise = Math.round(num * 100);
    const res = await apiRequest(`/api/v1/menu/items/${item.id}`, {
      method: "PATCH",
      body: { pricePaise: paise },
    });
    if (!res.ok) return setError({ message: res.error.message, requestId: res.error.requestId });
    setItems((prev) => prev.map((x) => (x.id === item.id ? { ...x, pricePaise: paise } : x)));
    setPriceEditId(null);
    setSuccess(`Updated price for "${item.name}".`);
  }

  async function saveDishPhoto(item: OwnerMenuItem, clear = false) {
    setError(null);
    const trimmed = photoDraft.trim();
    if (!clear && trimmed.length < 5) {
      return setError({ message: "Enter a valid Cloudinary/demo publicId (min 5 chars)." });
    }
    const image = clear
      ? null
      : { publicId: trimmed, width: 960, height: 960, bytes: 80_000, alt: item.name };
    const res = await apiRequest(`/api/v1/menu/items/${item.id}`, {
      method: "PATCH",
      body: { image },
    });
    if (!res.ok) return setError({ message: res.error.message, requestId: res.error.requestId });
    setPhotoEditId(null);
    setPhotoDraft("");
    setSuccess(clear ? `Cleared photo for "${item.name}".` : `Updated photo for "${item.name}".`);
  }

  async function archiveItem(item: OwnerMenuItem) {
    setError(null);
    const res = await apiRequest(`/api/v1/menu/items/${item.id}`, {
      method: "PATCH",
      body: { archived: true },
    });
    if (!res.ok) return setError({ message: res.error.message, requestId: res.error.requestId });
    setItems((prev) => prev.filter((x) => x.id !== item.id));
    setSuccess(`Archived "${item.name}" (old bills stay intact).`);
  }

  async function runBulkPreview() {
    const parsedRows = parseBulkTextClient(bulkText);
    if (parsedRows.length === 0) {
      return setError({ message: "Paste at least one menu row to preview." });
    }
    setBusy(true);
    setError(null);
    setSuccess(null);
    const res = await apiRequest<{ preview: BulkPreviewResp }>("/api/v1/menu/items/bulk", {
      method: "POST",
      body: { rows: parsedRows, dryRun: true },
    });
    setBusy(false);
    if (!res.ok) return setError({ message: res.error.message, requestId: res.error.requestId });
    setBulkRawRows(parsedRows);
    setBulkPreview(res.data.preview);
    setDietOverrides({});
    setExcludedRows({});
  }

  const remainingRows = (bulkPreview?.rows ?? []).filter((r) => !excludedRows[r.lineNumber]);
  const unresolvedCount = remainingRows.filter((r) => {
    if (r.status === "error") return true;
    const effectiveDiet = dietOverrides[r.lineNumber] ?? r.diet;
    return !effectiveDiet;
  }).length;

  async function commitBulk() {
    if (!bulkPreview || remainingRows.length === 0 || unresolvedCount > 0) return;
    setBusy(true);
    setError(null);
    const rowsToCommit = remainingRows.map((r) => {
      const raw = bulkRawRows[r.lineNumber - 1];
      return {
        category: r.category,
        item: r.item,
        price: raw?.price ?? String((r.pricePaise ?? 0) / 100),
        diet: dietOverrides[r.lineNumber] ?? r.diet ?? "",
        description: r.description,
      };
    });
    const res = await apiRequest<{ createdCount: number }>("/api/v1/menu/items/bulk", {
      method: "POST",
      idempotencyKey: crypto.randomUUID(),
      body: { rows: rowsToCommit, dryRun: false },
    });
    setBusy(false);
    if (!res.ok) return setError({ message: res.error.message, requestId: res.error.requestId });
    setBulkText("");
    setBulkRawRows([]);
    setBulkPreview(null);
    setSuccess(`Saved ${res.data.createdCount} menu items in one transaction.`);
    await refresh();
  }

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Menu manager</h1>
        <div className="flex gap-1.5">
          {(["items", "categories", "bulk"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`min-h-11 rounded-lg px-3.5 text-sm font-medium capitalize ${
                tab === t ? "bg-[#0F172A] text-white" : "border border-[#CBD5E1] bg-white"
              }`}
            >
              {t === "bulk" ? "Bulk paste" : t}
            </button>
          ))}
        </div>
      </div>

      {error && <StatusBanner tone="error" message={error.message} requestId={error.requestId} />}
      {success && <StatusBanner tone="success" message={success} />}

      {tab === "categories" && (
        <section className="space-y-4">
          <div className="flex gap-2 rounded-xl border border-[#E2E8F0] bg-white p-4">
            <input
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="New category name"
              className="min-h-12 flex-1 rounded-lg border border-[#CBD5E1] px-3 text-sm"
            />
            <button
              type="button"
              disabled={busy}
              onClick={createCat}
              className="min-h-12 rounded-lg bg-[#0F172A] px-4 text-sm font-medium text-white"
            >
              Add category
            </button>
          </div>
          <ul className="divide-y divide-[#E2E8F0] rounded-xl border border-[#E2E8F0] bg-white">
            {activeCategories.map((cat, idx) => (
              <li key={cat.id} className="flex flex-wrap items-center gap-2 p-3">
                <input
                  value={renameMap[cat.id] ?? cat.name}
                  onChange={(e) => setRenameMap((m) => ({ ...m, [cat.id]: e.target.value }))}
                  className="min-h-11 flex-1 min-w-36 rounded-lg border border-[#CBD5E1] px-2.5 text-sm"
                />
                <button
                  type="button"
                  onClick={() => renameCat(cat)}
                  className="min-h-11 rounded-lg border border-[#CBD5E1] px-3 text-xs font-medium"
                >
                  Save
                </button>
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => moveCat(idx, -1)}
                  className="min-h-11 min-w-11 rounded-lg border border-[#CBD5E1] text-sm disabled:opacity-40"
                  aria-label={`Move ${cat.name} up`}
                >
                  ↑
                </button>
                <button
                  type="button"
                  disabled={idx === activeCategories.length - 1}
                  onClick={() => moveCat(idx, 1)}
                  className="min-h-11 min-w-11 rounded-lg border border-[#CBD5E1] text-sm disabled:opacity-40"
                  aria-label={`Move ${cat.name} down`}
                >
                  ↓
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {tab === "items" && (
        <section className="space-y-4">
          <div className="grid gap-2 rounded-xl border border-[#E2E8F0] bg-white p-4 sm:grid-cols-6">
            <select
              value={itemCat}
              onChange={(e) => setItemCat(e.target.value)}
              className="min-h-11 rounded-lg border border-[#CBD5E1] px-2.5 text-sm sm:col-span-2"
            >
              {activeCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <input
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              placeholder="Dish name"
              className="min-h-11 rounded-lg border border-[#CBD5E1] px-3 text-sm sm:col-span-2"
            />
            <input
              type="number"
              step="0.5"
              value={itemPrice}
              onChange={(e) => setItemPrice(e.target.value)}
              placeholder="Price ₹"
              className="min-h-11 rounded-lg border border-[#CBD5E1] px-3 text-sm"
            />
            <select
              value={itemDiet}
              onChange={(e) => setItemDiet(e.target.value as "veg" | "non-veg" | "egg")}
              className="min-h-11 rounded-lg border border-[#CBD5E1] px-2.5 text-sm"
            >
              <option value="veg">Veg</option>
              <option value="non-veg">Non-veg</option>
              <option value="egg">Egg</option>
            </select>
            <input
              value={itemDesc}
              onChange={(e) => setItemDesc(e.target.value)}
              placeholder="Short description (optional)"
              className="min-h-11 rounded-lg border border-[#CBD5E1] px-3 text-sm sm:col-span-4"
            />
            <button
              type="button"
              disabled={busy}
              onClick={addItem}
              className="min-h-11 rounded-lg bg-[#0F172A] px-4 text-sm font-medium text-white sm:col-span-2"
            >
              Add item
            </button>
          </div>

          <div className="divide-y divide-[#E2E8F0] rounded-xl border border-[#E2E8F0] bg-white">
            {items.map((item) => (
              <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 p-3.5">
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-sm text-[#0F172A] truncate">
                    {item.name}{" "}
                    <span className="text-xs font-normal uppercase text-[#64748B]">
                      · {item.diet}
                    </span>
                  </p>
                  <p className="text-xs text-[#64748B]">
                    {categories.find((c) => c.id === item.categoryId)?.name ?? "Uncategorized"}
                  </p>
                </div>

                {/* Two-tap price edit */}
                <div className="flex flex-wrap items-center gap-2">
                  {priceEditId === item.id ? (
                    <>
                      <input
                        type="number"
                        value={priceDraft}
                        onChange={(e) => setPriceDraft(e.target.value)}
                        className="min-h-10 w-24 rounded-lg border border-[#CBD5E1] px-2 text-sm tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() => saveInlinePrice(item)}
                        className="min-h-10 rounded-lg bg-[#0F172A] px-3 text-xs font-medium text-white"
                      >
                        Save ₹
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setPriceEditId(item.id);
                        setPriceDraft(String(item.pricePaise / 100));
                      }}
                      className="min-h-10 rounded-lg border border-[#CBD5E1] px-3 text-sm font-semibold tabular-nums"
                    >
                      {formatRupeesFromPaise(item.pricePaise)}
                    </button>
                  )}

                  {/* Two-tap featured toggle */}
                  <button
                    type="button"
                    onClick={() => toggleFeatured(item)}
                    className={`min-h-10 rounded-lg px-3 text-xs font-semibold ${
                      item.featured
                        ? "bg-[#FEF3C7] text-[#92400E]"
                        : "border border-[#CBD5E1] bg-white text-[#475569]"
                    }`}
                  >
                    {item.featured ? "Featured" : "Standard"}
                  </button>

                  {/* Dish photo attach / clear */}
                  {photoEditId === item.id ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <input
                        value={photoDraft}
                        onChange={(e) => setPhotoDraft(e.target.value)}
                        placeholder="publicId (e.g. demo:paneer-tikka)"
                        className="min-h-10 w-44 rounded-lg border border-[#CBD5E1] px-2 text-xs font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => saveDishPhoto(item, false)}
                        className="min-h-10 rounded-lg bg-[#0F172A] px-2.5 text-xs font-medium text-white"
                      >
                        Save photo
                      </button>
                      <button
                        type="button"
                        onClick={() => saveDishPhoto(item, true)}
                        className="min-h-10 rounded-lg border border-[#CBD5E1] px-2 text-xs"
                      >
                        Clear
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setPhotoEditId(item.id);
                        setPhotoDraft("");
                      }}
                      className="min-h-10 rounded-lg border border-[#CBD5E1] px-2.5 text-xs font-medium text-[#334155]"
                    >
                      Photo
                    </button>
                  )}

                  {/* Two-tap availability switch */}
                  <button
                    type="button"
                    onClick={() => toggleAvailable(item)}
                    className={`min-h-10 rounded-lg px-3 text-xs font-semibold ${
                      item.available
                        ? "bg-[#DCFCE7] text-[#166534]"
                        : "bg-[#F1F5F9] text-[#475569]"
                    }`}
                  >
                    {item.available ? "Available" : "Hidden"}
                  </button>
                  <button
                    type="button"
                    onClick={() => archiveItem(item)}
                    className="min-h-10 rounded-lg border border-[#FECACA] px-2.5 text-xs text-[#991B1B]"
                  >
                    Archive
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === "bulk" && (
        <section className="space-y-4">
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-3">
            <p className="text-sm text-[#334155]">
              Paste CSV or Excel/Google Sheets lines (max 200 rows):{" "}
              <code className="text-xs bg-[#F1F5F9] px-1 py-0.5 rounded">
                category, item, price[, diet][, description]
              </code>
              . Missing diet values are never guessed — you pick Veg / Non-veg / Egg in the preview.
            </p>
            <textarea
              rows={7}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder={"Starters, Paneer Tikka, 320, veg\nMains, Butter Chicken, 390, non-veg\nBreads, Garlic Naan, 90"}
              className="w-full rounded-lg border border-[#CBD5E1] p-3 font-mono text-xs"
            />
            <button
              type="button"
              disabled={busy}
              onClick={runBulkPreview}
              className="min-h-11 rounded-lg bg-[#0F172A] px-5 text-sm font-medium text-white"
            >
              {busy ? "Checking…" : "Preview rows"}
            </button>
          </div>

          {bulkPreview && (
            <div className="space-y-3 rounded-xl border border-[#E2E8F0] bg-white p-4">
              <div className="flex flex-wrap gap-2 text-xs font-medium">
                <span className="rounded-full bg-[#F1F5F9] px-3 py-1">Total: {bulkPreview.summary.total}</span>
                <span className="rounded-full bg-[#DCFCE7] px-3 py-1 text-[#166534]">Ready: {bulkPreview.summary.ready}</span>
                <span className="rounded-full bg-[#FEF3C7] px-3 py-1 text-[#92400E]">Needs diet: {bulkPreview.summary.needsDiet}</span>
                <span className="rounded-full bg-[#FEE2E2] px-3 py-1 text-[#991B1B]">Errors: {bulkPreview.summary.errors}</span>
                {bulkPreview.summary.newCategories.length > 0 && (
                  <span className="rounded-full bg-[#E0F2FE] px-3 py-1 text-[#075985]">
                    New categories: {bulkPreview.summary.newCategories.join(", ")}
                  </span>
                )}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] text-[#475569]">
                      <th className="py-2 pr-2">#</th>
                      <th className="py-2 pr-2">Category</th>
                      <th className="py-2 pr-2">Item</th>
                      <th className="py-2 pr-2">Price</th>
                      <th className="py-2 pr-2">Diet</th>
                      <th className="py-2 pr-2">Notes</th>
                      <th className="py-2">Skip</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9]">
                    {bulkPreview.rows.map((row) => {
                      const excluded = Boolean(excludedRows[row.lineNumber]);
                      const chosenDiet = dietOverrides[row.lineNumber] ?? row.diet ?? "";
                      return (
                        <tr key={row.lineNumber} className={excluded ? "opacity-40" : ""}>
                          <td className="py-2 pr-2">{row.lineNumber}</td>
                          <td className="py-2 pr-2">{row.category}</td>
                          <td className="py-2 pr-2 font-medium">{row.item}</td>
                          <td className="py-2 pr-2 tabular-nums">
                            {row.pricePaise !== null ? formatRupeesFromPaise(row.pricePaise) : "—"}
                          </td>
                          <td className="py-2 pr-2">
                            <select
                              value={chosenDiet}
                              disabled={excluded}
                              onChange={(e) =>
                                setDietOverrides((m) => ({
                                  ...m,
                                  [row.lineNumber]: e.target.value as "veg" | "non-veg" | "egg",
                                }))
                              }
                              className={`min-h-9 rounded border px-1.5 text-xs ${
                                !chosenDiet && !excluded ? "border-[#B45309] bg-[#FFFBEB]" : "border-[#CBD5E1]"
                              }`}
                            >
                              <option value="">Choose…</option>
                              <option value="veg">Veg</option>
                              <option value="non-veg">Non-veg</option>
                              <option value="egg">Egg</option>
                            </select>
                          </td>
                          <td className="py-2 pr-2">
                            {row.errors.map((err, i) => (
                              <span key={i} className="block text-[#B91C1C]">
                                {err}
                              </span>
                            ))}
                            {row.warnings.map((w, i) => (
                              <span key={i} className="block text-[#B45309]">
                                {w}
                              </span>
                            ))}
                          </td>
                          <td className="py-2">
                            <input
                              type="checkbox"
                              checked={excluded}
                              onChange={(e) =>
                                setExcludedRows((m) => ({ ...m, [row.lineNumber]: e.target.checked }))
                              }
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E2E8F0]">
                <p className="text-xs text-[#475569]">
                  {unresolvedCount > 0
                    ? `${unresolvedCount} row(s) need diet selected or error skipped before saving.`
                    : `Ready to commit ${remainingRows.length} rows atomically.`}
                </p>
                <button
                  type="button"
                  disabled={busy || remainingRows.length === 0 || unresolvedCount > 0}
                  onClick={commitBulk}
                  className="min-h-11 rounded-lg bg-[#0F172A] px-5 text-sm font-semibold text-white disabled:opacity-40"
                >
                  Save all ({remainingRows.length})
                </button>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
