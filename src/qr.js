// Cache Dash: Offline ISO 18004 SVG QR Code generator for Shareable Course Links
import qrcode from 'qrcode-generator';

export const MAX_QR_TEXT_LENGTH = 1800;

/**
 * Generates a crisp, scalable inline SVG QR code (EC Level L) for a URL or string.
 * Returns null if text is empty or exceeds reliable mobile camera scan density.
 */
export function generateQrSvg(text, { margin = 2 } = {}) {
  const str = String(text || '').trim();
  if (!str || str.length > MAX_QR_TEXT_LENGTH) return null;

  const qr = qrcode(0, 'L');
  qr.addData(str);
  qr.make();

  const count = qr.getModuleCount();
  const size = count + margin * 2;
  const paths = [];
  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (qr.isDark(r, c)) {
        paths.push(`M${c + margin},${r + margin}h1v1h-1z`);
      }
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges" role="img" aria-label="Scannable QR code for this Cache Dash course"><rect width="${size}" height="${size}" fill="#ffffff"/><path d="${paths.join('')}" fill="#0f172a"/></svg>`;
}
