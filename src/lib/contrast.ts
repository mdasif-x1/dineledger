// Pure WCAG 2.2 relative luminance & contrast ratio helpers (DESIGN.md §3).

const HEX_COLOR = /^#([0-9a-fA-F]{6})$/;

function srgbToLinear(channel255: number): number {
  const c = channel255 / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

export function getRelativeLuminance(hex: string): number | null {
  const match = HEX_COLOR.exec(hex.trim());
  if (!match) return null;
  const raw = match[1]!;
  const r = parseInt(raw.slice(0, 2), 16);
  const g = parseInt(raw.slice(2, 4), 16);
  const b = parseInt(raw.slice(4, 6), 16);
  return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
}

export function getContrastRatio(hexA: string, hexB: string): number {
  const lumA = getRelativeLuminance(hexA);
  const lumB = getRelativeLuminance(hexB);
  if (lumA === null || lumB === null) {
    throw new RangeError("Contrast check requires 6-digit hex colors (e.g. #8E1230)");
  }
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Picks accessible foreground text (#1C1917 dark or #FFFFFF white) for a fill color,
 * ensuring maximum contrast.
 */
export function pickReadableTextColor(bgHex: string): "#1C1917" | "#FFFFFF" {
  const darkRatio = getContrastRatio(bgHex, "#1C1917");
  const whiteRatio = getContrastRatio(bgHex, "#FFFFFF");
  return darkRatio >= whiteRatio ? "#1C1917" : "#FFFFFF";
}

/**
 * DESIGN.md §3: saving a theme verifies 4.5:1 contrast for primary text pairs.
 * Accent (e.g. gold #F2B705) is used ONLY as a fill with dark text or text on dark,
 * never as text on cream.
 */
export function validateThemeContrast(theme: {
  primary: string;
  accent: string;
  background?: string;
  text?: string;
}): { ok: boolean; failures: string[] } {
  const bg = theme.background ?? "#FBF6EE";
  const text = theme.text ?? "#1C1917";
  const failures: string[] = [];

  const primaryOnBg = getContrastRatio(theme.primary, bg);
  if (primaryOnBg < 4.5) {
    failures.push(`Primary (${theme.primary}) on background (${bg}) contrast is ${primaryOnBg.toFixed(2)}:1 (< 4.5:1)`);
  }

  const primaryText = pickReadableTextColor(theme.primary);
  const textOnPrimary = getContrastRatio(theme.primary, primaryText);
  if (textOnPrimary < 4.5) {
    failures.push(`Text (${primaryText}) on primary (${theme.primary}) contrast is ${textOnPrimary.toFixed(2)}:1 (< 4.5:1)`);
  }

  const accentText = pickReadableTextColor(theme.accent);
  const textOnAccent = getContrastRatio(theme.accent, accentText);
  if (textOnAccent < 4.5) {
    failures.push(`Text (${accentText}) on accent (${theme.accent}) contrast is ${textOnAccent.toFixed(2)}:1 (< 4.5:1)`);
  }

  const bodyOnBg = getContrastRatio(text, bg);
  if (bodyOnBg < 4.5) {
    failures.push(`Body text (${text}) on background (${bg}) contrast is ${bodyOnBg.toFixed(2)}:1 (< 4.5:1)`);
  }

  return { ok: failures.length === 0, failures };
}
