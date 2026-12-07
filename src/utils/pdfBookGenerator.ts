/**
 * Real Multi-Page PDF E-Book Synthesizer powered by pdf-lib
 * Produces genuine printable multi-page PDF documents for Free Sample Previews & Full Purchases.
 */

import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { BookDefinition, sanitizeBookSlug } from '../data/booksCatalogData';

export interface GenerateBookPdfOptions {
  mode: 'sample' | 'full';
  buyerName?: string;
  buyerEmail?: string;
  orderId?: string;
}

function toAsciiSafe(text: string): string {
  // Standard Helvetica / TimesRoman in pdf-lib uses WinAnsi; strip/replace unsupported glyphs cleanly
  return String(text || '')
    .replace(/[₹]/g, 'INR ')
    .replace(/[•]/g, '-')
    .replace(/[—–]/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/→/g, '->')
    .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, ' ')
    .trim();
}

function wrapTextToLines(text: string, maxCharsPerLine: number): string[] {
  const words = toAsciiSafe(text).split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxCharsPerLine) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export async function generateBookPdfBytes(
  book: BookDefinition,
  options: GenerateBookPdfOptions
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(toAsciiSafe(book.title));
  doc.setAuthor(toAsciiSafe(book.author || 'Sohit Aarya'));
  doc.setSubject(toAsciiSafe(book.subtitle));
  doc.setCreator('MultipleDarkNews Digital Publishing');

  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);
  const fontMono = await doc.embedFont(StandardFonts.Courier);

  const pageWidth = 595.28; // A4
  const pageHeight = 841.89;
  const marginX = 52;
  const contentWidth = pageWidth - marginX * 2;

  const crimson = rgb(1, 0.15, 0.22);
  const obsidian = rgb(0.05, 0.05, 0.06);
  const slateText = rgb(0.18, 0.2, 0.24);
  const mutedText = rgb(0.45, 0.48, 0.54);
  const paperTint = rgb(0.97, 0.97, 0.98);

  // ==========================================
  // PAGE 1: EDITORIAL COVER PAGE
  // ==========================================
  const cover = doc.addPage([pageWidth, pageHeight]);
  cover.drawRectangle({ x: 0, y: 0, width: pageWidth, height: pageHeight, color: obsidian });
  cover.drawRectangle({ x: 0, y: pageHeight - 14, width: pageWidth, height: 14, color: crimson });
  cover.drawRectangle({ x: marginX, y: pageHeight - 92, width: 64, height: 4, color: crimson });

  cover.drawText('MULTIPLEDARKNEWS DIGITAL EDITION', {
    x: marginX,
    y: pageHeight - 76,
    size: 10,
    font: fontMono,
    color: crimson,
  });

  cover.drawText(toAsciiSafe(book.category.toUpperCase()), {
    x: marginX,
    y: pageHeight - 135,
    size: 11,
    font: fontMono,
    color: rgb(0.7, 0.74, 0.8),
  });

  const titleLines = wrapTextToLines(book.title, 28);
  let cursorY = pageHeight - 185;
  for (const line of titleLines.slice(0, 5)) {
    cover.drawText(line, {
      x: marginX,
      y: cursorY,
      size: 28,
      font: fontBold,
      color: rgb(1, 1, 1),
    });
    cursorY -= 36;
  }

  cursorY -= 12;
  const subLines = wrapTextToLines(book.subtitle, 56);
  for (const line of subLines.slice(0, 4)) {
    cover.drawText(line, {
      x: marginX,
      y: cursorY,
      size: 13,
      font: fontRegular,
      color: rgb(0.78, 0.8, 0.85),
    });
    cursorY -= 20;
  }

  // Edition & License Box at Bottom of Cover
  cover.drawRectangle({
    x: marginX,
    y: 78,
    width: contentWidth,
    height: 120,
    color: rgb(0.09, 0.09, 0.11),
    borderColor: rgb(0.22, 0.22, 0.26),
    borderWidth: 1,
  });

  cover.drawText(`AUTHOR: ${toAsciiSafe(book.author)}`, {
    x: marginX + 18,
    y: 168,
    size: 11,
    font: fontBold,
    color: rgb(1, 1, 1),
  });

  const editionLabel =
    options.mode === 'sample'
      ? 'EDITION: FREE SAMPLE PREVIEW (COVER + TOC + EXCERPT)'
      : 'EDITION: FULL UNLOCKED DIGITAL PDF';
  cover.drawText(editionLabel, {
    x: marginX + 18,
    y: 146,
    size: 9.5,
    font: fontMono,
    color: crimson,
  });

  if (options.buyerName || options.orderId) {
    cover.drawText(
      `LICENSED TO: ${toAsciiSafe(options.buyerName || 'Verified Reader')} | REF: ${toAsciiSafe(options.orderId || 'DIRECT')}`,
      {
        x: marginX + 18,
        y: 124,
        size: 9,
        font: fontMono,
        color: rgb(0.75, 0.78, 0.84),
      }
    );
  }

  cover.drawText(`https://tools.multipledarknews.com/books/${sanitizeBookSlug(book.slug)}`, {
    x: marginX + 18,
    y: 98,
    size: 9,
    font: fontMono,
    color: rgb(0.55, 0.58, 0.65),
  });

  // ==========================================
  // PAGE 2: TABLE OF CONTENTS & HIGHLIGHTS
  // ==========================================
  const toc = doc.addPage([pageWidth, pageHeight]);
  toc.drawRectangle({ x: 0, y: 0, width: pageWidth, height: pageHeight, color: rgb(1, 1, 1) });
  toc.drawRectangle({ x: 0, y: pageHeight - 8, width: pageWidth, height: 8, color: crimson });

  toc.drawText('TABLE OF CONTENTS & HIGHLIGHTS', {
    x: marginX,
    y: pageHeight - 62,
    size: 16,
    font: fontBold,
    color: obsidian,
  });

  let tocY = pageHeight - 102;
  toc.drawText('Overview:', { x: marginX, y: tocY, size: 11, font: fontBold, color: crimson });
  tocY -= 18;
  for (const line of wrapTextToLines(book.description, 78)) {
    toc.drawText(line, { x: marginX, y: tocY, size: 10.5, font: fontRegular, color: slateText });
    tocY -= 15;
  }

  tocY -= 16;
  toc.drawText('Included Chapters:', { x: marginX, y: tocY, size: 11, font: fontBold, color: obsidian });
  tocY -= 20;

  const chaptersToInclude = options.mode === 'sample' ? book.chapters.slice(0, 1) : book.chapters;
  book.chapters.forEach((ch, idx) => {
    const lockedTag = options.mode === 'sample' && idx > 0 ? ' [Full Edition]' : ' [Included Below]';
    for (const line of wrapTextToLines(`${idx + 1}. ${ch.title}${lockedTag}`, 74)) {
      toc.drawText(line, {
        x: marginX,
        y: tocY,
        size: 10.5,
        font: idx === 0 || options.mode === 'full' ? fontBold : fontRegular,
        color: idx === 0 || options.mode === 'full' ? obsidian : mutedText,
      });
      tocY -= 15;
    }
    for (const sLine of wrapTextToLines(ch.summary, 78)) {
      toc.drawText(sLine, { x: marginX + 12, y: tocY, size: 9.5, font: fontRegular, color: mutedText });
      tocY -= 13;
    }
    tocY -= 8;
  });

  toc.drawText('Page 2 — MultipleDarkNews Digital Publishing', {
    x: marginX,
    y: 34,
    size: 8.5,
    font: fontMono,
    color: mutedText,
  });

  // ==========================================
  // CHAPTER PAGES
  // ==========================================
  let pageNumber = 3;
  for (const ch of chaptersToInclude) {
    const page = doc.addPage([pageWidth, pageHeight]);
    page.drawRectangle({ x: 0, y: 0, width: pageWidth, height: pageHeight, color: rgb(1, 1, 1) });
    page.drawRectangle({ x: marginX, y: pageHeight - 44, width: 42, height: 3, color: crimson });

    let y = pageHeight - 72;
    for (const tLine of wrapTextToLines(ch.title, 48)) {
      page.drawText(tLine, { x: marginX, y, size: 17, font: fontBold, color: obsidian });
      y -= 23;
    }

    y -= 6;
    for (const sLine of wrapTextToLines(ch.summary, 76)) {
      page.drawText(sLine, { x: marginX, y, size: 11, font: fontBold, color: crimson });
      y -= 16;
    }

    y -= 12;
    for (const bLine of wrapTextToLines(ch.body, 78)) {
      page.drawText(bLine, { x: marginX, y, size: 11, font: fontRegular, color: slateText });
      y -= 17;
    }

    y -= 16;
    const takeaways = ch.keyTakeaways || [];
    if (takeaways.length > 0 && y > 180) {
      const boxHeight = Math.min(220, takeaways.length * 36 + 44);
      page.drawRectangle({
        x: marginX,
        y: y - boxHeight,
        width: contentWidth,
        height: boxHeight,
        color: paperTint,
        borderColor: rgb(0.86, 0.88, 0.91),
        borderWidth: 1,
      });

      let boxY = y - 24;
      page.drawText('KEY ACTIONABLE TAKEAWAYS', {
        x: marginX + 16,
        y: boxY,
        size: 9.5,
        font: fontMono,
        color: crimson,
      });
      boxY -= 18;

      for (const item of takeaways) {
        for (const kLine of wrapTextToLines(`- ${item}`, 70)) {
          if (boxY > y - boxHeight + 12) {
            page.drawText(kLine, { x: marginX + 16, y: boxY, size: 10, font: fontRegular, color: obsidian });
            boxY -= 14;
          }
        }
        boxY -= 4;
      }
    }

    page.drawText(
      `Page ${pageNumber} — ${toAsciiSafe(book.title).slice(0, 48)} — MultipleDarkNews`,
      {
        x: marginX,
        y: 34,
        size: 8.5,
        font: fontMono,
        color: mutedText,
      }
    );
    pageNumber++;
  }

  if (options.mode === 'sample') {
    const endPage = doc.addPage([pageWidth, pageHeight]);
    endPage.drawRectangle({ x: 0, y: 0, width: pageWidth, height: pageHeight, color: obsidian });
    endPage.drawText('END OF FREE SAMPLE PREVIEW', {
      x: marginX,
      y: pageHeight - 160,
      size: 20,
      font: fontBold,
      color: rgb(1, 1, 1),
    });
    endPage.drawText(
      toAsciiSafe(`Unlock all ${book.chapters.length} chapters & full checklists online:`),
      {
        x: marginX,
        y: pageHeight - 196,
        size: 12,
        font: fontRegular,
        color: rgb(0.8, 0.82, 0.86),
      }
    );
    endPage.drawText(`https://tools.multipledarknews.com/books/${sanitizeBookSlug(book.slug)}`, {
      x: marginX,
      y: pageHeight - 224,
      size: 11,
      font: fontMono,
      color: crimson,
    });
  }

  return doc.save();
}

export function triggerPdfDownload(bytes: Uint8Array, fileName: string): void {
  const safeName = (fileName || 'book.pdf').replace(/[^a-zA-Z0-9._-]/g, '-');
  const finalName = safeName.toLowerCase().endsWith('.pdf') ? safeName : `${safeName}.pdf`;
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = finalName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function stampPdfWithWebsiteBranding(pdfBytes: Uint8Array, bookTitle: string): Promise<Uint8Array> {
  try {
    const srcDoc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
    const newDoc = await PDFDocument.create();

    const fontBold = await newDoc.embedFont(StandardFonts.HelveticaBold);
    const fontRegular = await newDoc.embedFont(StandardFonts.Helvetica);
    const fontMono = await newDoc.embedFont(StandardFonts.Courier);

    const pageWidth = 595.28;
    const pageHeight = 841.89;
    const marginX = 52;
    const crimson = rgb(1, 0.15, 0.22);
    const obsidian = rgb(0.05, 0.05, 0.06);

    // Create official MultipleDarkNews Branded Cover Page at index 0
    const cover = newDoc.addPage([pageWidth, pageHeight]);
    cover.drawRectangle({ x: 0, y: 0, width: pageWidth, height: pageHeight, color: obsidian });
    cover.drawRectangle({ x: 0, y: pageHeight - 14, width: pageWidth, height: 14, color: crimson });

    cover.drawText('MULTIPLEDARKNEWS DIGITAL PUBLISHING PLATFORM', {
      x: marginX,
      y: pageHeight - 76,
      size: 9.5,
      font: fontMono,
      color: crimson,
    });

    cover.drawText('OFFICIAL VERIFIED E-BOOK EDITION', {
      x: marginX,
      y: pageHeight - 130,
      size: 11,
      font: fontMono,
      color: rgb(0.7, 0.74, 0.8),
    });

    const titleLines = wrapTextToLines(bookTitle, 28);
    let cursorY = pageHeight - 175;
    for (const line of titleLines.slice(0, 5)) {
      cover.drawText(line, {
        x: marginX,
        y: cursorY,
        size: 26,
        font: fontBold,
        color: rgb(1, 1, 1),
      });
      cursorY -= 34;
    }

    // Website & Link Box
    cover.drawRectangle({
      x: marginX,
      y: 120,
      width: pageWidth - marginX * 2,
      height: 110,
      color: rgb(0.09, 0.09, 0.11),
      borderColor: crimson,
      borderWidth: 1.5,
    });

    cover.drawText('DOWNLOADED FROM MULTIPLEDARKNEWS TOOLS', {
      x: marginX + 20,
      y: 195,
      size: 10,
      font: fontBold,
      color: crimson,
    });

    cover.drawText('Website: https://tools.multipledarknews.com', {
      x: marginX + 20,
      y: 168,
      size: 12,
      font: fontBold,
      color: rgb(1, 1, 1),
    });

    cover.drawText('Parent Publication: https://multipledarknews.com', {
      x: marginX + 20,
      y: 144,
      size: 10,
      font: fontMono,
      color: rgb(0.75, 0.78, 0.84),
    });

    // Copy pages from srcDoc
    const copiedPages = await newDoc.copyPages(srcDoc, srcDoc.getPageIndices());
    for (const page of copiedPages) {
      newDoc.addPage(page);
    }

    return await newDoc.save();
  } catch (err) {
    console.error('Error branding PDF:', err);
    return pdfBytes;
  }
}

