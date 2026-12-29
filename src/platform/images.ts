import crypto from "node:crypto";
import { z } from "zod";
import { getEnv } from "./env";
import { AppError } from "./errors";

// Allowed image formats (TRD §6): strictly JPEG, PNG, WebP (no SVG/HTML/GIF).
export const ALLOWED_IMAGE_FORMATS = ["jpeg", "jpg", "png", "webp"] as const;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB max raw upload
export const RESPONSIVE_WIDTHS = [320, 640, 960] as const;

export type UploadKind = "menu" | "site";

export const uploadSignSchema = z.strictObject({
  kind: z.enum(["menu", "site"]),
  contentType: z.enum(["image/jpeg", "image/png", "image/webp"]),
  bytes: z.number().int().min(1).max(MAX_IMAGE_BYTES),
  // DESIGN.md §5: owner explicitly confirms they have the right to use the photo.
  rightsConfirmed: z.literal(true),
});

export const uploadCompleteSchema = z.strictObject({
  kind: z.enum(["menu", "site"]),
  publicId: z.string().trim().min(5).max(240),
  alt: z.string().trim().min(1).max(140),
});

export function buildTenantUploadFolder(restaurantId: string, kind: UploadKind): string {
  const env = getEnv().APP_ENV;
  return `${env}/${restaurantId}/${kind}`;
}

export function signCloudinaryParams(params: Record<string, string | number>, apiSecret: string): string {
  const sorted = Object.keys(params)
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join("&");
  return crypto.createHash("sha1").update(`${sorted}${apiSecret}`).digest("hex");
}

export function createSignedUpload(restaurantId: string, input: z.infer<typeof uploadSignSchema>) {
  const env = getEnv();
  if (!env.CLOUDINARY_CLOUD_NAME || !env.CLOUDINARY_API_KEY || !env.CLOUDINARY_API_SECRET) {
    throw new AppError(
      "VALIDATION",
      "Image uploads are not configured in this environment yet.",
    );
  }

  const folder = buildTenantUploadFolder(restaurantId, input.kind);
  const timestamp = Math.floor(Date.now() / 1000);
  const paramsToSign = {
    allowed_formats: "jpg,jpeg,png,webp",
    folder,
    timestamp,
  };
  const signature = signCloudinaryParams(paramsToSign, env.CLOUDINARY_API_SECRET);

  return {
    cloudName: env.CLOUDINARY_CLOUD_NAME,
    apiKey: env.CLOUDINARY_API_KEY,
    timestamp,
    folder,
    allowedFormats: paramsToSign.allowed_formats,
    signature,
    maxBytes: MAX_IMAGE_BYTES,
    uploadUrl: `https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/image/upload`,
  };
}

export interface VerifiedAsset {
  publicId: string;
  width: number;
  height: number;
  bytes: number;
  format: string;
  alt: string;
}

export interface CloudinaryResourcePayload {
  public_id?: string;
  resource_type?: string;
  format?: string;
  width?: number;
  height?: number;
  bytes?: number;
}

export type CloudinaryFetcher = (
  publicId: string,
  config: { cloudName: string; apiKey: string; apiSecret: string },
) => Promise<CloudinaryResourcePayload | null>;

const defaultCloudinaryFetcher: CloudinaryFetcher = async (publicId, cfg) => {
  const encodedId = encodeURIComponent(publicId);
  const authHeader = `Basic ${Buffer.from(`${cfg.apiKey}:${cfg.apiSecret}`).toString("base64")}`;
  const res = await fetch(
    `https://api.cloudinary.com/v1_1/${cfg.cloudName}/resources/image/upload/${encodedId}`,
    {
      method: "GET",
      headers: { Authorization: authHeader },
      signal: AbortSignal.timeout(5_000),
    },
  );
  if (res.status === 404) return null;
  if (!res.ok) {
    throw new AppError("INTERNAL", "Failed to verify uploaded image.");
  }
  return (await res.json()) as CloudinaryResourcePayload;
};

let activeFetcher: CloudinaryFetcher = defaultCloudinaryFetcher;

export function setCloudinaryFetcherForTests(fetcher: CloudinaryFetcher | null): void {
  activeFetcher = fetcher ?? defaultCloudinaryFetcher;
}

/**
 * Verifies an uploaded image strictly belongs to this tenant & upload kind,
 * is an allowed raster format, and obeys size limits (TRD §6).
 */
export async function verifyAndFinalizeUpload(
  restaurantId: string,
  input: z.infer<typeof uploadCompleteSchema>,
): Promise<VerifiedAsset> {
  const expectedPrefix = `${buildTenantUploadFolder(restaurantId, input.kind)}/`;
  if (!input.publicId.startsWith(expectedPrefix) || input.publicId.includes("..")) {
    throw new AppError("FORBIDDEN", "Uploaded asset does not belong to this restaurant.");
  }

  const env = getEnv();
  if (!env.CLOUDINARY_CLOUD_NAME || !env.CLOUDINARY_API_KEY || !env.CLOUDINARY_API_SECRET) {
    throw new AppError("VALIDATION", "Image uploads are not configured in this environment yet.");
  }

  const meta = await activeFetcher(input.publicId, {
    cloudName: env.CLOUDINARY_CLOUD_NAME,
    apiKey: env.CLOUDINARY_API_KEY,
    apiSecret: env.CLOUDINARY_API_SECRET,
  });
  if (!meta || meta.public_id !== input.publicId) {
    throw new AppError("NOT_FOUND", "Uploaded image could not be found.");
  }
  if (meta.resource_type !== "image") {
    throw new AppError("VALIDATION", "Only image assets are allowed.");
  }
  const format = (meta.format ?? "").toLowerCase();
  if (!(ALLOWED_IMAGE_FORMATS as readonly string[]).includes(format)) {
    throw new AppError("VALIDATION", "Only JPEG, PNG, and WebP images are allowed.");
  }
  const bytes = meta.bytes ?? 0;
  const width = meta.width ?? 0;
  const height = meta.height ?? 0;
  if (bytes <= 0 || bytes > MAX_IMAGE_BYTES) {
    throw new AppError("VALIDATION", "Image exceeds the 5 MB limit.");
  }
  if (width <= 0 || height <= 0) {
    throw new AppError("VALIDATION", "Invalid image dimensions.");
  }

  return {
    publicId: input.publicId,
    width,
    height,
    bytes,
    format,
    alt: input.alt,
  };
}

export function buildCloudinaryUrl(publicId: string, width: number, cloudName?: string): string {
  const cloud = cloudName ?? process.env.CLOUDINARY_CLOUD_NAME ?? "";
  if (!cloud) return "";
  return `https://res.cloudinary.com/${cloud}/image/upload/f_auto,q_auto,c_limit,w_${width}/${publicId}`;
}

export function buildCloudinarySrcSet(publicId: string, cloudName?: string): string {
  const cloud = cloudName ?? process.env.CLOUDINARY_CLOUD_NAME ?? "";
  if (!cloud) return "";
  return RESPONSIVE_WIDTHS.map((w) => `${buildCloudinaryUrl(publicId, w, cloud)} ${w}w`).join(", ");
}
