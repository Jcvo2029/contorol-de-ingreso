import { PDFDocument, PDFFont, StandardFonts, rgb } from 'pdf-lib';
import { MarquillaAprobacion, MarquillaAprobacionItem } from './types';
import { cleanNoteText, normalizeMedida } from './utils';

export const DECLARACION_OFICIAL =
  'Se deja constancia de que la marquilla fue revisada y su contenido fue verificado, validando que la información registrada corresponde a los requisitos establecidos para su aprobación.';

export const DECLARACION_AUTORIZACION =
  'Con la firma del presente documento se autoriza la producción y uso de la marquilla conforme a las especificaciones, diseño, medidas y contenido verificados en la muestra adjunta.';

const MESES_LARGO = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

/** Formats YYYY-MM-DD as "10 de diciembre de 2026" to match Contex's official Actas. */
export function formatLongDateCO(dateStr?: string): string {
  if (!dateStr) return '';
  const m = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return dateStr;
  const day = parseInt(m[3], 10);
  const monthName = MESES_LARGO[parseInt(m[2], 10) - 1] || m[2];
  return `${day} de ${monthName} de ${m[1]}`;
}

/** Normalizes single-item legacy approvals and new multi-marquilla approvals into one array. */
export function getAprobacionItems(
  record: MarquillaAprobacion | null,
  fallbackMedida?: string
): MarquillaAprobacionItem[] {
  if (!record) return [];
  if (Array.isArray(record.items) && record.items.length > 0) {
    return record.items.map((it) => ({
      referencia: it.referencia || '',
      medida: normalizeMedida(it.medida || ''),
      imagenMuestra: it.imagenMuestra || null,
    }));
  }
  return [
    {
      referencia: record.marquillaReferencia || '',
      medida: normalizeMedida(record.medida || fallbackMedida || ''),
      imagenMuestra: record.imagenMuestra || null,
    },
  ];
}

/** Replaces non-WinAnsi characters so StandardFonts in pdf-lib never throw encoding errors. */
function sanitizeWinAnsi(text: string): string {
  return (text || '')
    .replace(/[\u2014\u2013]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2022/g, '-')
    .replace(/\u00A0/g, ' ')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '');
}

function wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const clean = sanitizeWinAnsi(text).replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      if (font.widthOfTextAtSize(word, size) > maxWidth) {
        let chunk = '';
        for (const ch of word) {
          if (font.widthOfTextAtSize(chunk + ch, size) <= maxWidth) {
            chunk += ch;
          } else {
            if (chunk) lines.push(chunk);
            chunk = ch;
          }
        }
        current = chunk;
      } else {
        current = word;
      }
    }
  }
  if (current) lines.push(current);
  return lines;
}

function dataUrlToBytes(dataUrl: string): { bytes: Uint8Array; isPng: boolean } | null {
  try {
    const match = dataUrl.match(/^data:image\/(png|jpe?g);base64,(.+)$/i);
    if (!match) return null;
    const isPng = match[1].toLowerCase() === 'png';
    const binary = atob(match[2]);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return { bytes, isPng };
  } catch {
    return null;
  }
}

async function fetchPublicImageBytes(url: string): Promise<Uint8Array | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const buf = await res.arrayBuffer();
    return new Uint8Array(buf);
  } catch {
    return null;
  }
}

function drawDashedRect(
  page: any,
  x: number,
  y: number,
  w: number,
  h: number,
  color: any,
  dash = 5,
  gap = 4,
  thickness = 0.85
) {
  for (let cx = x; cx < x + w; cx += dash + gap) {
    const endX = Math.min(cx + dash, x + w);
    page.drawLine({ start: { x: cx, y }, end: { x: endX, y }, thickness, color });
    page.drawLine({ start: { x: cx, y: y + h }, end: { x: endX, y: y + h }, thickness, color });
  }
  for (let cy = y; cy < y + h; cy += dash + gap) {
    const endY = Math.min(cy + dash, y + h);
    page.drawLine({ start: { x, y: cy }, end: { x, y: endY }, thickness, color });
    page.drawLine({ start: { x: x + w, y: cy }, end: { x: x + w, y: endY }, thickness, color });
  }
}

/**
 * Generates and downloads an official Contex S.A.S. "Acta de Aprobación de Marquilla" PDF
 * supporting 1 or multiple marquillas in a single clean Letter page.
 * Pass `null` to generate the clean blank printable format.
 */
export async function downloadAprobacionMarquillaPdf(
  record: MarquillaAprobacion | null,
  fallbackMedida?: string
): Promise<void> {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([612, 792]); // US Letter
  const { width, height } = page.getSize();

  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const inkBlack = rgb(17 / 255, 24 / 255, 39 / 255);
  const headingInk = rgb(31 / 255, 41 / 255, 55 / 255);
  const labelInk = rgb(55 / 255, 65 / 255, 81 / 255);
  const mutedInk = rgb(107 / 255, 114 / 255, 128 / 255);
  const lightRule = rgb(229 / 255, 231 / 255, 235 / 255);
  const mediumRule = rgb(203 / 255, 213 / 255, 225 / 255);
  const tableHeadBg = rgb(243 / 255, 244 / 255, 246 / 255);
  const softBoxBg = rgb(250 / 255, 250 / 255, 250 / 255);

  const items = getAprobacionItems(record, fallbackMedida);
  const isMulti = items.length > 1;

  const marginX = 50;
  const contentW = width - marginX * 2;
  let y = height - 42;

  // === 1. HEADER ===
  const headerH = 54;
  const headerBottomY = y - headerH;

  const logoBytes = await fetchPublicImageBytes('/img/logo-contexsas.png?v=3');
  if (logoBytes) {
    try {
      const logoImg = await pdfDoc.embedPng(logoBytes);
      const scale = Math.min(126 / logoImg.width, 48 / logoImg.height);
      const drawW = logoImg.width * scale;
      const drawH = logoImg.height * scale;
      page.drawImage(logoImg, {
        x: marginX,
        y: headerBottomY + (headerH - drawH) / 2 + 2,
        width: drawW,
        height: drawH,
      });
    } catch {
      page.drawText('CONTEX S.A.S.', { x: marginX, y: headerBottomY + 20, size: 16, font: fontBold, color: inkBlack });
    }
  } else {
    page.drawText('CONTEX S.A.S.', { x: marginX, y: headerBottomY + 20, size: 16, font: fontBold, color: inkBlack });
  }

  const fechaLabel = 'Fecha Aprobación: ';
  const fechaVal = record?.fecha ? formatLongDateCO(record.fecha) : '_______________________';
  const fechaLabelW = fontBold.widthOfTextAtSize(fechaLabel, 10);
  const fechaValW = fontRegular.widthOfTextAtSize(sanitizeWinAnsi(fechaVal), 10);
  const fechaStartX = width - marginX - (fechaLabelW + fechaValW);
  const fechaY = headerBottomY + (record?.consecutivo ? 29 : 21);

  page.drawText(fechaLabel, { x: fechaStartX, y: fechaY, size: 10, font: fontBold, color: inkBlack });
  page.drawText(sanitizeWinAnsi(fechaVal), { x: fechaStartX + fechaLabelW, y: fechaY, size: 10, font: fontRegular, color: headingInk });

  if (record?.consecutivo) {
    const consecLbl = 'Consecutivo: ';
    const consecVal = sanitizeWinAnsi(record.consecutivo);
    const cw1 = fontBold.widthOfTextAtSize(consecLbl, 9);
    const cw2 = fontRegular.widthOfTextAtSize(consecVal, 9);
    const cx = width - marginX - (cw1 + cw2);
    page.drawText(consecLbl, { x: cx, y: fechaY - 14, size: 9, font: fontBold, color: labelInk });
    page.drawText(consecVal, { x: cx + cw1, y: fechaY - 14, size: 9, font: fontRegular, color: mutedInk });
  }

  page.drawLine({
    start: { x: marginX, y: headerBottomY },
    end: { x: width - marginX, y: headerBottomY },
    thickness: 1,
    color: lightRule,
  });

  // === 2. TITLE ===
  y = headerBottomY - 26;
  const mainTitle = isMulti ? 'ACTA DE APROBACIÓN DE MARQUILLAS' : 'ACTA DE APROBACIÓN DE MARQUILLA';
  const mainTitleW = fontBold.widthOfTextAtSize(mainTitle, 13.5);
  page.drawText(mainTitle, {
    x: (width - mainTitleW) / 2,
    y,
    size: 13.5,
    font: fontBold,
    color: inkBlack,
  });

  const drawSectionHeading = (title: string, spaceAbove = 20) => {
    y -= spaceAbove;
    page.drawText(sanitizeWinAnsi(title), { x: marginX, y, size: 10.5, font: fontBold, color: headingInk });
    y -= 5;
    page.drawLine({ start: { x: marginX, y }, end: { x: width - marginX, y }, thickness: 0.9, color: lightRule });
  };

  // === 3. DATOS DE QUIEN APRUEBA (Nombre Completo & Cargo únicamente) ===
  drawSectionHeading('Datos de Quien Aprueba', 20);

  const colGap = 24;
  const colW = (contentW - colGap) / 2;
  const col2X = marginX + colW + colGap;

  const drawGridField = (x: number, topY: number, label: string, value: string, fieldW: number) => {
    page.drawText(sanitizeWinAnsi(label), { x, y: topY, size: 8.5, font: fontBold, color: labelInk });
    if (value) {
      const valLine = wrapText(value, fontRegular, 10, fieldW)[0] || '';
      page.drawText(valLine, { x, y: topY - 14, size: 10, font: fontRegular, color: inkBlack });
    } else {
      page.drawLine({ start: { x, y: topY - 15 }, end: { x: x + fieldW - 12, y: topY - 15 }, thickness: 0.7, color: mediumRule });
    }
  };

  y -= 15;
  drawGridField(marginX, y, 'Nombre Completo', record?.nombre || '', colW);
  drawGridField(col2X, y, 'Cargo', record?.cargo || '', colW);

  // === 4. DATOS DE LA(S) MARQUILLA(S) (Referencia / Marquilla & Medida) ===
  y -= 24;
  drawSectionHeading(isMulti ? `Datos de las Marquillas (${items.length})` : 'Datos de la Marquilla', 12);

  y -= 8;
  const tblHeaderH = 21;
  const tblRowH = items.length > 3 ? 19 : 22;
  const c1W = contentW * 0.68;

  page.drawRectangle({ x: marginX, y: y - tblHeaderH, width: contentW, height: tblHeaderH, color: tableHeadBg });
  page.drawLine({ start: { x: marginX, y: y - tblHeaderH }, end: { x: width - marginX, y: y - tblHeaderH }, thickness: 1.2, color: lightRule });

  const thY = y - 14;
  page.drawText('Referencia / Marquilla', { x: marginX + 8, y: thY, size: 8.5, font: fontBold, color: labelInk });
  page.drawText('Medida', { x: marginX + c1W + 8, y: thY, size: 8.5, font: fontBold, color: labelInk });
  y -= tblHeaderH;

  if (items.length > 0) {
    for (const it of items.slice(0, 6)) {
      const tdY = y - (tblRowH - 7);
      page.drawLine({ start: { x: marginX, y: y - tblRowH }, end: { x: width - marginX, y: y - tblRowH }, thickness: 0.85, color: lightRule });
      const refText = wrapText(it.referencia || '---', fontRegular, 9.5, c1W - 14)[0] || '---';
      const medText = wrapText(normalizeMedida(it.medida) || '---', fontRegular, 9.5, contentW - c1W - 14)[0] || '---';
      page.drawText(refText, { x: marginX + 8, y: tdY, size: 9.5, font: fontRegular, color: headingInk });
      page.drawText(medText, { x: marginX + c1W + 8, y: tdY, size: 9.5, font: fontRegular, color: headingInk });
      y -= tblRowH;
    }
  } else {
    page.drawLine({ start: { x: marginX, y: y - tblRowH }, end: { x: width - marginX, y: y - tblRowH }, thickness: 0.85, color: lightRule });
    y -= tblRowH;
  }

  // === 5. MUESTRA(S) DE LA MARQUILLA ===
  drawSectionHeading(isMulti ? 'Muestras de las Marquillas' : 'Muestra de la Marquilla', 14);
  y -= 10;

  // Compute remaining vertical budget cleanly so declaration + signature NEVER overflow page 1
  const obsClean = record?.observacion ? cleanNoteText(record.observacion) : '';
  const reservedBottom = 225 + (obsClean ? 42 : !record ? 32 : 0);
  const availableSampleH = Math.max(120, Math.min(210, y - reservedBottom));

  if (items.length <= 1) {
    const sampleBoxY = y - availableSampleH;
    page.drawRectangle({ x: marginX, y: sampleBoxY, width: contentW, height: availableSampleH, color: softBoxBg });
    drawDashedRect(page, marginX, sampleBoxY, contentW, availableSampleH, mediumRule, 5, 4, 0.9);

    let embeddedOk = false;
    const singleImgUrl = items[0]?.imagenMuestra;
    if (singleImgUrl) {
      const parsed = dataUrlToBytes(singleImgUrl);
      if (parsed) {
        try {
          const embedded = parsed.isPng ? await pdfDoc.embedPng(parsed.bytes) : await pdfDoc.embedJpg(parsed.bytes);
          const pad = 12;
          const scale = Math.min((contentW - pad * 2) / embedded.width, (availableSampleH - pad * 2) / embedded.height, 1);
          const drawW = embedded.width * scale;
          const drawH = embedded.height * scale;
          page.drawImage(embedded, {
            x: marginX + (contentW - drawW) / 2,
            y: sampleBoxY + (availableSampleH - drawH) / 2,
            width: drawW,
            height: drawH,
          });
          embeddedOk = true;
        } catch {
          embeddedOk = false;
        }
      }
    }

    if (!embeddedOk) {
      const ph = 'ESPACIO PARA PEGAR LA MARQUILLA';
      const phW = fontBold.widthOfTextAtSize(ph, 10);
      page.drawText(ph, { x: marginX + (contentW - phW) / 2, y: sampleBoxY + availableSampleH / 2 + 2, size: 10, font: fontBold, color: mutedInk });
      const hint = 'Adherir la muestra física verificada antes de autorizar producción';
      const hintW = fontRegular.widthOfTextAtSize(hint, 8.2);
      page.drawText(hint, { x: marginX + (contentW - hintW) / 2, y: sampleBoxY + availableSampleH / 2 - 14, size: 8.2, font: fontRegular, color: mutedInk });
    }
    y = sampleBoxY - 10;
  } else {
    // 2-column grid of sample boxes for 2–4 marquillas (fits cleanly on 1 single Letter page!)
    const displayItems = items.slice(0, 4);
    const cols = 2;
    const rowsCount = Math.ceil(displayItems.length / cols);
    const gapX = 10;
    const gapY = 10;
    const cellW = (contentW - gapX) / cols;
    const cellH = Math.max(82, Math.floor((availableSampleH - gapY * (rowsCount - 1)) / rowsCount));

    for (let idx = 0; idx < displayItems.length; idx++) {
      const it = displayItems[idx];
      const rIdx = Math.floor(idx / cols);
      const cIdx = idx % cols;
      const bx = marginX + cIdx * (cellW + gapX);
      const by = y - (rIdx + 1) * cellH - rIdx * gapY;

      page.drawRectangle({ x: bx, y: by, width: cellW, height: cellH, color: softBoxBg });
      drawDashedRect(page, bx, by, cellW, cellH, mediumRule, 4, 3, 0.85);

      // Caption at bottom of cell
      const cap = sanitizeWinAnsi(`${it.referencia}${it.medida ? ` (${it.medida})` : ''}`).slice(0, 36);
      const capW = fontBold.widthOfTextAtSize(cap, 7.5);
      page.drawText(cap, { x: bx + (cellW - capW) / 2, y: by + 6, size: 7.5, font: fontBold, color: labelInk });

      let ok = false;
      if (it.imagenMuestra) {
        const parsed = dataUrlToBytes(it.imagenMuestra);
        if (parsed) {
          try {
            const emb = parsed.isPng ? await pdfDoc.embedPng(parsed.bytes) : await pdfDoc.embedJpg(parsed.bytes);
            const maxW = cellW - 14;
            const maxH = cellH - 26;
            const scale = Math.min(maxW / emb.width, maxH / emb.height, 1);
            const dw = emb.width * scale;
            const dh = emb.height * scale;
            page.drawImage(emb, {
              x: bx + (cellW - dw) / 2,
              y: by + 18 + (maxH - dh) / 2,
              width: dw,
              height: dh,
            });
            ok = true;
          } catch {
            ok = false;
          }
        }
      }
      if (!ok) {
        const ph = 'ESPACIO MUESTRA FÍSICA';
        const phW = fontBold.widthOfTextAtSize(ph, 7.8);
        page.drawText(ph, { x: bx + (cellW - phW) / 2, y: by + cellH / 2 + 2, size: 7.8, font: fontBold, color: mutedInk });
      }
    }

    y = y - rowsCount * cellH - (rowsCount - 1) * gapY - 10;
  }

  // === 6. OBSERVACIONES ===
  if (obsClean) {
    drawSectionHeading('Observaciones', 10);
    y -= 13;
    const obsLines = wrapText(obsClean, fontRegular, 9.2, contentW).slice(0, 2);
    for (const line of obsLines) {
      page.drawText(line, { x: marginX, y, size: 9.2, font: fontRegular, color: headingInk });
      y -= 12.5;
    }
    y -= 4;
  } else if (!record) {
    drawSectionHeading('Observaciones', 10);
    y -= 18;
    page.drawLine({ start: { x: marginX, y }, end: { x: width - marginX, y }, thickness: 0.7, color: mediumRule });
    y -= 10;
  }

  // === 7. DECLARACIÓN ===
  y -= 8;
  const p1Lines = wrapText(DECLARACION_OFICIAL, fontRegular, 9.3, contentW);
  for (const line of p1Lines) {
    page.drawText(line, { x: marginX, y, size: 9.3, font: fontRegular, color: headingInk });
    y -= 13.5;
  }
  y -= 3;
  const p2Lines = wrapText(DECLARACION_AUTORIZACION, fontRegular, 9.3, contentW);
  for (const line of p2Lines) {
    page.drawText(line, { x: marginX, y, size: 9.3, font: fontRegular, color: headingInk });
    y -= 13.5;
  }

  // === 8. FIRMA (Single centered signature: Revisado y Aprobado por) ===
  const sigLineY = Math.max(66, Math.min(y - 58, 114));
  const sigW = 240;
  const sigX = (width - sigW) / 2;
  const centerX = width / 2;

  const drawCenteredText = (txt: string, cx: number, posY: number, size: number, font: PDFFont, color: any) => {
    const clean = sanitizeWinAnsi(txt);
    const w = font.widthOfTextAtSize(clean, size);
    page.drawText(clean, { x: cx - w / 2, y: posY, size, font, color });
  };

  if (record?.firma) {
    const parsedSig = dataUrlToBytes(record.firma);
    if (parsedSig) {
      try {
        const sigImg = parsedSig.isPng ? await pdfDoc.embedPng(parsedSig.bytes) : await pdfDoc.embedJpg(parsedSig.bytes);
        const scale = Math.min(190 / sigImg.width, 54 / sigImg.height, 1);
        const drawW = sigImg.width * scale;
        const drawH = sigImg.height * scale;
        page.drawImage(sigImg, { x: centerX - drawW / 2, y: sigLineY + 4, width: drawW, height: drawH });
      } catch {}
    }
  }

  page.drawLine({ start: { x: sigX, y: sigLineY }, end: { x: sigX + sigW, y: sigLineY }, thickness: 1, color: inkBlack });
  drawCenteredText('Revisado y Aprobado por:', centerX, sigLineY - 14, 9.2, fontBold, inkBlack);
  drawCenteredText(record?.nombre || '___________________________', centerX, sigLineY - 27, 9, fontRegular, headingInk);
  drawCenteredText(record?.cargo || 'Cargo / Firma de Aprobación', centerX, sigLineY - 39, 8.2, fontRegular, mutedInk);

  const pdfBytes = await pdfDoc.save();
  const blob = new Blob([pdfBytes as unknown as BlobPart], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const safeRef = (record?.marquillaReferencia || '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
  a.download = record
    ? `Acta_Aprobacion_Marquilla_${record.consecutivo}${safeRef ? `_${safeRef}` : ''}.pdf`
    : 'Formato_Aprobacion_Marquilla_CONTEX.pdf';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
