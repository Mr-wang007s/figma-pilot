/** Convert hex color string to Figma RGB (0-1 range) */
export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const h = hex.replace('#', '');
  const num = parseInt(h.length === 3
    ? h.split('').map(c => c + c).join('')
    : h, 16);
  return {
    r: ((num >> 16) & 255) / 255,
    g: ((num >> 8) & 255) / 255,
    b: (num & 255) / 255,
  };
}

/** Convert Figma RGB (0-1 range) to hex string */
export function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (v: number) => Math.round(v * 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

/** Compare two colors with tolerance */
export function colorsEqual(
  a: { r: number; g: number; b: number },
  b: { r: number; g: number; b: number },
  tolerance = 0.01
): boolean {
  return (
    Math.abs(a.r - b.r) <= tolerance &&
    Math.abs(a.g - b.g) <= tolerance &&
    Math.abs(a.b - b.b) <= tolerance
  );
}

/** Compare hex color strings */
export function hexColorsEqual(a: string, b: string): boolean {
  return hexToRgb(a).r === hexToRgb(b).r &&
    hexToRgb(a).g === hexToRgb(b).g &&
    hexToRgb(a).b === hexToRgb(b).b;
}
