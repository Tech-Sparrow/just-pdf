import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import type { EditElement, PageDimensions } from "./types";

function hexToRgb(hex: string) {
  const h = hex.replace("#", "");
  return {
    r: parseInt(h.slice(0, 2), 16) / 255,
    g: parseInt(h.slice(2, 4), 16) / 255,
    b: parseInt(h.slice(4, 6), 16) / 255,
  };
}

function toRgb(hex: string) {
  const { r, g, b } = hexToRgb(hex);
  return rgb(r, g, b);
}

/**
 * Remove characters that the WinAnsi-encoded standard PDF fonts cannot render.
 * This covers:
 *   - C0 control chars (0x00–0x08, 0x0B–0x0C, 0x0E–0x1F) — keeps \t and \n
 *   - DEL (0x7F)
 *   - C1 control chars (0x80–0x9F) — e.g. 0x83 "No Break Here" from pdfjs
 */
function toWinAnsiSafe(str: string): string {
  return str.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F-\x9F]/g, "");
}

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(",")[1];
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export async function applyChangesToPdf(
  originalBuffer: ArrayBuffer,
  elements: EditElement[],
  pageDimensions: PageDimensions[],
  renderScale: number
): Promise<Blob> {
  const pdfDoc = await PDFDocument.load(originalBuffer);
  const pages = pdfDoc.getPages();

  // Group by page
  const byPage = new Map<number, EditElement[]>();
  for (const el of elements) {
    if (!byPage.has(el.pageIndex)) byPage.set(el.pageIndex, []);
    byPage.get(el.pageIndex)!.push(el);
  }

  for (const [pageIndex, pageEls] of byPage) {
    const page = pages[pageIndex];
    if (!page) continue;
    const dims = pageDimensions[pageIndex];
    if (!dims) continue;

    const { pdfHeight } = dims;
    const rs = renderScale;

    for (const el of pageEls) {
      const xPdf = el.x / rs;
      const wPdf = el.width / rs;
      const hPdf = el.height / rs;
      // PDF y is bottom-up; canvas y is top-down
      const yPdf = pdfHeight - el.y / rs - hPdf;

      switch (el.type) {
        case "whiteout":
          page.drawRectangle({ x: xPdf, y: yPdf, width: wPdf, height: hPdf, color: rgb(1, 1, 1) });
          break;

        case "highlight": {
          const c = hexToRgb(el.color);
          page.drawRectangle({ x: xPdf, y: yPdf, width: wPdf, height: hPdf, color: rgb(c.r, c.g, c.b), opacity: 0.4 });
          break;
        }

        case "rect": {
          const hasStroke = el.strokeColor !== "transparent";
          const hasFill = el.fillColor !== "transparent";
          page.drawRectangle({
            x: xPdf, y: yPdf, width: wPdf, height: hPdf,
            color: hasFill ? toRgb(el.fillColor) : undefined,
            borderColor: hasStroke ? toRgb(el.strokeColor) : undefined,
            borderWidth: hasStroke ? el.strokeWidth : undefined,
          });
          break;
        }

        case "circle": {
          const hasStroke = el.strokeColor !== "transparent";
          const hasFill = el.fillColor !== "transparent";
          page.drawEllipse({
            x: xPdf + wPdf / 2,
            y: yPdf + hPdf / 2,
            xScale: wPdf / 2,
            yScale: hPdf / 2,
            color: hasFill ? toRgb(el.fillColor) : undefined,
            borderColor: hasStroke ? toRgb(el.strokeColor) : undefined,
            borderWidth: hasStroke ? el.strokeWidth : undefined,
          });
          break;
        }

        case "line": {
          // Draw as thin rect
          page.drawLine({
            start: { x: xPdf, y: yPdf + hPdf / 2 },
            end: { x: xPdf + wPdf, y: yPdf + hPdf / 2 },
            color: toRgb(el.strokeColor),
            thickness: el.strokeWidth,
          });
          break;
        }

        case "text": {
          // If this element replaced existing PDF text, white-out the
          // original area first so the old text doesn't bleed through.
          if (el.replaceOriginal) {
            const ro = el.replaceOriginal;
            const roW = ro.width / rs;
            const roH = ro.height / rs;
            const roX = ro.x / rs;
            const roY = pdfHeight - ro.y / rs - roH;
            page.drawRectangle({ x: roX, y: roY, width: roW, height: roH, color: rgb(1, 1, 1) });
          }

          const fontName =
            el.bold && el.italic ? StandardFonts.HelveticaBoldOblique :
            el.bold ? StandardFonts.HelveticaBold :
            el.italic ? StandardFonts.HelveticaOblique :
            el.fontFamily === "Courier" ? StandardFonts.Courier :
            el.fontFamily === "Times-Roman" ? StandardFonts.TimesRoman :
            StandardFonts.Helvetica;

          const font = await pdfDoc.embedFont(fontName);
          const { r, g, b } = hexToRgb(el.color);
          const lines = el.content.split("\n");
          const lineHeight = el.fontSize * 1.4;
          // Start at top of element box, work downward
          const startY = yPdf + hPdf - el.fontSize;

          lines.forEach((line, i) => {
            const safeLine = toWinAnsiSafe(line);
            const lineY = startY - i * lineHeight;
            if (lineY >= 0 && safeLine.length > 0) {
              page.drawText(safeLine, {
                x: xPdf,
                y: lineY,
                size: el.fontSize,
                font,
                color: rgb(r, g, b),
              });
            }
          });
          break;
        }

        case "image":
        case "signature": {
          try {
            const isPng = el.src.startsWith("data:image/png");
            const imgBytes = dataUrlToBytes(el.src);
            const embedded = isPng
              ? await pdfDoc.embedPng(imgBytes)
              : await pdfDoc.embedJpg(imgBytes);
            page.drawImage(embedded, { x: xPdf, y: yPdf, width: wPdf, height: hPdf });
          } catch (e) {
            console.warn("Could not embed image:", e);
          }
          break;
        }
      }
    }
  }

  const bytes = await pdfDoc.save();
  const plain = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(plain).set(bytes);
  return new Blob([plain], { type: "application/pdf" });
}
