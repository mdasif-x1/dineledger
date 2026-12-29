import mongoose from "mongoose";
import { connectDb } from "@/platform/db";
import { getRestaurantModel, type RestaurantDoc } from "./model";
import type { CreateRestaurantInput, SiteSettingsInput } from "./schema";

export interface RestaurantRecord {
  id: string;
  name: string;
  tagline: string;
  isSampleDemo: boolean;
  domains: string[];
  status: "active" | "suspended";
  plan: string;
  paidUntil: Date;
  graceDays: number;
  suspendedAt: Date | null;
  theme: {
    preset: string;
    primary: string;
    accent: string;
  };
  sections: {
    offers: boolean;
    categories: boolean;
    featured: boolean;
    story: boolean;
    gallery: boolean;
  };
  content: {
    storyTitle: string;
    story: string;
    address: string;
    mapUrl: string;
    phone: string;
    whatsapp: string;
  };
  hours: Array<{ day: number; open: string; close: string; closed: boolean }>;
  offers: Array<{
    id: string;
    title: string;
    text: string;
    image?: string;
    startsOn?: string;
    endsOn?: string;
  }>;
  reviewUrl: string;
  logo: RestaurantDoc["logo"];
  hero: RestaurantDoc["hero"];
  gallery: RestaurantDoc["gallery"];
}

type LeanRestaurant = RestaurantDoc & {
  _id: mongoose.Types.ObjectId;
  offers: Array<{
    _id: mongoose.Types.ObjectId;
    title: string;
    text: string;
    image?: string | null;
    startsOn?: string | null;
    endsOn?: string | null;
  }>;
};

function toRecord(doc: LeanRestaurant): RestaurantRecord {
  return {
    id: String(doc._id),
    name: doc.name,
    tagline: doc.tagline ?? "",
    isSampleDemo: Boolean(doc.isSampleDemo),
    domains: [...doc.domains],
    status: doc.status,
    plan: doc.plan,
    paidUntil: doc.paidUntil,
    graceDays: doc.graceDays,
    suspendedAt: doc.suspendedAt ?? null,
    theme: {
      preset: doc.theme?.preset ?? "editorial",
      primary: doc.theme?.primary ?? "#8E1230",
      accent: doc.theme?.accent ?? "#F2B705",
    },
    sections: {
      offers: doc.sections?.offers ?? true,
      categories: doc.sections?.categories ?? true,
      featured: doc.sections?.featured ?? true,
      story: doc.sections?.story ?? true,
      gallery: doc.sections?.gallery ?? true,
    },
    content: {
      storyTitle: doc.content?.storyTitle ?? "",
      story: doc.content?.story ?? "",
      address: doc.content?.address ?? "",
      mapUrl: doc.content?.mapUrl ?? "",
      phone: doc.content?.phone ?? "",
      whatsapp: doc.content?.whatsapp ?? "",
    },
    hours: (doc.hours ?? []).map((h) => ({
      day: h.day,
      open: h.open,
      close: h.close,
      closed: Boolean(h.closed),
    })),
    offers: (doc.offers ?? []).map((o) => ({
      id: String(o._id),
      title: o.title,
      text: o.text,
      ...(o.image ? { image: o.image } : {}),
      ...(o.startsOn ? { startsOn: o.startsOn } : {}),
      ...(o.endsOn ? { endsOn: o.endsOn } : {}),
    })),
    reviewUrl: doc.reviewUrl ?? "",
    logo: doc.logo ?? null,
    hero: doc.hero ?? null,
    gallery: doc.gallery ?? [],
  };
}

export async function findRestaurantByDomain(domain: string): Promise<RestaurantRecord | null> {
  await connectDb();
  const doc = await getRestaurantModel()
    .findOne({ domains: domain.toLowerCase() })
    .lean<LeanRestaurant | null>();
  return doc ? toRecord(doc) : null;
}

export async function findRestaurantById(restaurantId: string): Promise<RestaurantRecord | null> {
  if (!mongoose.Types.ObjectId.isValid(restaurantId)) return null;
  await connectDb();
  const doc = await getRestaurantModel()
    .findOne({ _id: new mongoose.Types.ObjectId(restaurantId) })
    .lean<LeanRestaurant | null>();
  return doc ? toRecord(doc) : null;
}

export async function createRestaurantDoc(
  input: CreateRestaurantInput,
  session?: mongoose.ClientSession,
): Promise<RestaurantRecord> {
  await connectDb();
  const Restaurant = getRestaurantModel();
  const [created] = await Restaurant.create(
    [
      {
        name: input.name,
        tagline: input.tagline,
        isSampleDemo: input.isSampleDemo,
        domains: input.domains.map((d) => d.toLowerCase()),
        status: "active",
        plan: input.plan,
        paidUntil: input.paidUntil,
        graceDays: input.graceDays,
        suspendedAt: null,
      },
    ],
    session ? { session } : undefined,
  );
  if (!created) {
    throw new Error("Failed to create restaurant document");
  }
  return toRecord(created.toObject() as unknown as LeanRestaurant);
}

export async function updateRestaurantSiteSettings(
  restaurantId: string,
  input: SiteSettingsInput,
  session?: mongoose.ClientSession,
): Promise<RestaurantRecord | null> {
  if (!mongoose.Types.ObjectId.isValid(restaurantId)) return null;
  await connectDb();

  const updateFields: Record<string, unknown> = {};
  if (input.name !== undefined) updateFields.name = input.name;
  if (input.tagline !== undefined) updateFields.tagline = input.tagline;
  if (input.theme !== undefined) updateFields.theme = input.theme;
  if (input.sections !== undefined) updateFields.sections = input.sections;
  if (input.hours !== undefined) updateFields.hours = input.hours;
  if (input.offers !== undefined) updateFields.offers = input.offers;
  if (input.reviewUrl !== undefined) updateFields.reviewUrl = input.reviewUrl;
  if (input.content !== undefined) {
    for (const [k, v] of Object.entries(input.content)) {
      if (v !== undefined) updateFields[`content.${k}`] = v;
    }
  }

  const updated = await getRestaurantModel()
    .findOneAndUpdate(
      { _id: new mongoose.Types.ObjectId(restaurantId) },
      { $set: updateFields },
      { returnDocument: "after", runValidators: true, ...(session ? { session } : {}) },
    )
    .lean<LeanRestaurant | null>();

  return updated ? toRecord(updated) : null;
}

export async function syncRestaurantIndexes(): Promise<void> {
  await connectDb();
  await getRestaurantModel().syncIndexes();
}
