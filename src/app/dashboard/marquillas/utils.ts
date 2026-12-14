// Shared formatting, normalization, and text cleanup utilities for the Marquillas module
import { MarquillaAprobacion, MarquillaReferencia, MarquillaSolicitudSiesa } from './types';

const MESES_ES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

/** Local calendar date YYYY-MM-DD (avoids UTC day-shift after 7 PM UTC-5). */
export function getLocalTodayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Standard Colombian local date DD/MM/YYYY for consistent display across headers & badges. */
export function formatDateCO(dateStr?: string): string {
  if (!dateStr) return '---';
  const m = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  return dateStr;
}

/** Month label e.g. "Diciembre 2026". */
export function formatMonthLabel(ym: string): string {
  const m = ym.match(/^(\d{4})-(\d{2})$/);
  if (!m) return 'Todos los meses';
  const monthIdx = parseInt(m[2], 10) - 1;
  return `${MESES_ES[monthIdx] || m[2]} ${m[1]}`;
}

/** Shift YYYY-MM by +/- delta months. */
export function shiftMonth(ym: string, delta: number): string {
  const base = /^\d{4}-\d{2}$/.test(ym) ? ym : getLocalTodayStr().slice(0, 7);
  const [y, m] = base.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/**
 * Standardizes dimension separators (*, ×, X) into lowercase "x" without surrounding spaces.
 * Examples: "35*60" -> "35x60", "70 X 140" -> "70x140", "200*200*35" -> "200x200x35"
 */
export function normalizeMedida(raw?: string): string {
  if (!raw) return '';
  let s = raw.replace(/\s+/g, ' ').trim();
  // Normalize separators between digits or dimension tokens
  s = s.replace(/(\d)\s*[*×xX]\s*(\d)/g, '$1x$2');
  // Run a second pass for 3D dimensions like 200*200*35
  s = s.replace(/(\d)\s*[*×xX]\s*(\d)/g, '$1x$2');
  return s;
}

/**
 * Normalizes text for resilient search matching (treats *, ×, X equivalently, ignores accents & case).
 */
export function normalizeForSearch(raw?: string): string {
  return (raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/(\d)\s*[*×x]\s*(\d)/g, '$1x$2')
    .replace(/(\d)\s*[*×x]\s*(\d)/g, '$1x$2')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Cleans punctuation spacing and common Spanish typos in free-text observations.
 * Examples: "CORTADAS , PRIORIDAD" -> "CORTADAS, PRIORIDAD", "hize 1000" -> "hice 1000"
 */
export function cleanNoteText(raw?: string): string {
  if (!raw) return '';
  return raw
    .replace(/\s+/g, ' ')
    .replace(/\s+([,;:.!?])/g, '$1')
    .replace(/,([^\s])/g, ', $1')
    .replace(/\bhize\b/gi, (m) => (m === m.toUpperCase() ? 'HICE' : m[0] === 'H' ? 'Hice' : 'hice'))
    .trim();
}

/**
 * Finds the matching catalog reference for a marquilla name + optional medida.
 * Prefers exact (referencia + medida) match, falls back to referencia-only match.
 */
export function findMatchingReferencia(
  referencias: MarquillaReferencia[],
  marquilla?: string,
  medida?: string
): MarquillaReferencia | null {
  const mNorm = normalizeForSearch(marquilla);
  if (!mNorm) return null;
  const medNorm = normalizeForSearch(medida);

  if (medNorm) {
    const exactBoth = referencias.find(
      (r) => normalizeForSearch(r.referencia) === mNorm && normalizeForSearch(r.medida) === medNorm
    );
    if (exactBoth) return exactBoth;
  }

  // Exact match on referencia name (preferring one that has codigoSiesa if multiple sizes exist)
  const sameName = referencias.filter((r) => normalizeForSearch(r.referencia) === mNorm);
  if (sameName.length > 0) {
    return sameName.find((r) => Boolean(r.codigoSiesa)) || sameName[0];
  }

  // Match when marquilla string includes "REF MEDIDA" (e.g., "TELARY 70x140")
  const combinedMatch = referencias.find((r) => {
    const refFull = normalizeForSearch(`${r.referencia} ${r.medida || ''}`);
    return refFull === mNorm;
  });
  return combinedMatch || null;
}

/**
 * Returns true if an approval has been officially approved (either signed or 1-click approved by Ventas).
 */
export function isAprobacionAprobada(a?: MarquillaAprobacion | null): boolean {
  if (!a) return false;
  return Boolean(a.firma) || a.estadoAprobacion === 'Aprobada';
}

/**
 * Finds an approval record for a marquilla (supports multi-marquilla approvals and prefers approved ones first).
 */
export function findMatchingAprobacion(
  aprobaciones: MarquillaAprobacion[],
  marquilla?: string,
  medida?: string
): MarquillaAprobacion | null {
  const mNorm = normalizeForSearch(marquilla);
  if (!mNorm) return null;
  const mWithMed = normalizeForSearch(`${marquilla || ''} ${medida || ''}`);

  const matchesText = (raw?: string) => {
    const aNorm = normalizeForSearch(raw);
    if (!aNorm) return false;
    return aNorm === mNorm || aNorm === mWithMed || aNorm.startsWith(`${mNorm} `);
  };

  const matches = aprobaciones.filter((a) => {
    if (matchesText(a.marquillaReferencia)) return true;
    if (Array.isArray(a.items) && a.items.length > 0) {
      return a.items.some(
        (it) => matchesText(it.referencia) || matchesText(`${it.referencia} ${it.medida || ''}`)
      );
    }
    return false;
  });
  if (matches.length === 0) return null;
  return matches.find((a) => isAprobacionAprobada(a)) || matches[0];
}

/**
 * Finds an existing SIESA creation request matching a marquilla (preferring 'Creada' first).
 */
export function findMatchingSolicitudSiesa(
  solicitudes: MarquillaSolicitudSiesa[],
  marquilla?: string,
  medida?: string
): MarquillaSolicitudSiesa | null {
  const mNorm = normalizeForSearch(marquilla);
  if (!mNorm) return null;
  const medNorm = normalizeForSearch(medida);

  const matches = solicitudes.filter((s) => {
    const sNorm = normalizeForSearch(s.marquillaSolicitada);
    if (!sNorm) return false;
    if (!sNorm.includes(mNorm)) return false;
    if (medNorm && !sNorm.includes(medNorm)) return false;
    return true;
  });
  if (matches.length === 0) return null;
  return matches.find((s) => s.estado === 'Creada') || matches[0];
}

