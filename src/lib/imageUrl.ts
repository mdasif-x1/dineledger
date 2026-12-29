// Resolves image src & responsive srcset for either local demo WebP sets
// ("demo:<basename>", used exclusively in clearly-labeled sample demo seeds)
// or verified Cloudinary public IDs (f_auto,q_auto,w_320|640|960).

export interface ResolvedImage {
  src: string;
  srcSet: string;
}

export function resolveImage(publicId: string | null | undefined, cloudName?: string): ResolvedImage | null {
  if (!publicId) return null;
  if (publicId.startsWith("demo:")) {
    const base = publicId.slice(5).replace(/[^a-z0-9-]/gi, "");
    if (!base) return null;
    return {
      src: `/demo/${base}-640.webp`,
      srcSet: `/demo/${base}-320.webp 320w, /demo/${base}-640.webp 640w, /demo/${base}-960.webp 960w`,
    };
  }

  const cloud = cloudName ?? process.env.CLOUDINARY_CLOUD_NAME ?? "";
  if (!cloud) return null;
  const makeUrl = (w: number) =>
    `https://res.cloudinary.com/${cloud}/image/upload/f_auto,q_auto,c_limit,w_${w}/${publicId}`;
  return {
    src: makeUrl(640),
    srcSet: `${makeUrl(320)} 320w, ${makeUrl(640)} 640w, ${makeUrl(960)} 960w`,
  };
}
