import { MarquillaRequisicion } from './types';
import { getLocalTodayStr } from './utils';

export interface SmartScheduleConfig {
  dailyCapacity: number; // Unidades máximas por día hábil (ej. 10000)
  includeSaturday: boolean; // Siempre false: solo Lunes a Viernes hábiles (sin sábados, domingos ni festivos CO)
}

export interface RescheduleMove {
  req: MarquillaRequisicion;
  fromDate: string;
  toDate: string;
  remainingUnits: number;
  reason: string;
}

const STORAGE_KEY = 'marquillas_smart_schedule_cfg_v2';

export const DEFAULT_SCHEDULE_CONFIG: SmartScheduleConfig = {
  dailyCapacity: 10000,
  includeSaturday: false,
};

export function loadScheduleConfig(): SmartScheduleConfig {
  if (typeof window === 'undefined') return DEFAULT_SCHEDULE_CONFIG;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SCHEDULE_CONFIG;
    const parsed = JSON.parse(raw);
    const cap = Number(parsed?.dailyCapacity);
    return {
      dailyCapacity: Number.isFinite(cap) && cap >= 100 ? cap : DEFAULT_SCHEDULE_CONFIG.dailyCapacity,
      includeSaturday: false,
    };
  } catch {
    return DEFAULT_SCHEDULE_CONFIG;
  }
}

export function saveScheduleConfig(cfg: SmartScheduleConfig): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...cfg, includeSaturday: false }));
  } catch {}
}

/** Calculates Easter Sunday (Gregorian algorithm) for any year. */
function getEasterSunday(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31); // 3=March, 4=April
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day);
}

/** Ley Emiliani (Colombia): if date is not Monday, shift to the next Monday. */
function moveToNextMonday(year: number, month1Based: number, day: number): string {
  const d = new Date(year, month1Based - 1, day);
  const dow = d.getDay(); // 0=Sun, 1=Mon, ...
  if (dow !== 1) {
    const delta = dow === 0 ? 1 : 8 - dow;
    d.setDate(d.getDate() + delta);
  }
  return toDateStr(d);
}

function shiftFromDate(base: Date, days: number): string {
  const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + days);
  return toDateStr(d);
}

const holidayCache = new Map<number, Map<string, string>>();

/** Returns a Map<YYYY-MM-DD, holidayName> of all 18 official Colombian public holidays for a given year. */
export function getColombianHolidaysForYear(year: number): Map<string, string> {
  if (holidayCache.has(year)) return holidayCache.get(year)!;
  const map = new Map<string, string>();
  const pad = (n: number) => String(n).padStart(2, '0');

  // Fixed holidays
  map.set(`${year}-01-01`, 'Año Nuevo');
  map.set(`${year}-05-01`, 'Día del Trabajo');
  map.set(`${year}-07-20`, 'Independencia');
  map.set(`${year}-08-07`, 'Batalla de Boyacá');
  map.set(`${year}-12-08`, 'Inmaculada Concepción');
  map.set(`${year}-12-25`, 'Navidad');

  // Ley Emiliani holidays (shifted to Monday)
  map.set(moveToNextMonday(year, 1, 6), 'Reyes Magos');
  map.set(moveToNextMonday(year, 3, 19), 'San José');
  map.set(moveToNextMonday(year, 6, 29), 'San Pedro y San Pablo');
  map.set(moveToNextMonday(year, 8, 15), 'Asunción de la Virgen');
  map.set(moveToNextMonday(year, 10, 12), 'Día de la Raza');
  map.set(moveToNextMonday(year, 11, 1), 'Todos los Santos');
  map.set(moveToNextMonday(year, 11, 11), 'Independencia de Cartagena');

  // Easter-based holidays
  const easter = getEasterSunday(year);
  map.set(shiftFromDate(easter, -3), 'Jueves Santo');
  map.set(shiftFromDate(easter, -2), 'Viernes Santo');
  map.set(shiftFromDate(easter, 43), 'Ascensión del Señor');
  map.set(shiftFromDate(easter, 64), 'Corpus Christi');
  map.set(shiftFromDate(easter, 71), 'Sagrado Corazón');

  holidayCache.set(year, map);
  return map;
}

export function getColombianHolidayName(dateStr: string): string | null {
  const m = (dateStr || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  const year = Number(m[1]);
  return getColombianHolidaysForYear(year).get(`${m[1]}-${m[2]}-${m[3]}`) || null;
}

export function parseDateLocal(dateStr: string): Date {
  const m = (dateStr || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return new Date();
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

export function toDateStr(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Working day in Colombia for Marquillas smart scheduling:
 * Strictly Monday–Friday, excluding Saturdays, Sundays, and Colombian public holidays.
 */
export function isWorkingDay(dateStr: string, _includeSaturday = false): boolean {
  const dow = parseDateLocal(dateStr).getDay(); // 0 = Sunday, 6 = Saturday
  if (dow === 0 || dow === 6) return false;
  if (getColombianHolidayName(dateStr)) return false;
  return true;
}

export function addDays(dateStr: string, days: number): string {
  const d = parseDateLocal(dateStr);
  d.setDate(d.getDate() + days);
  return toDateStr(d);
}

/** Returns dateStr if it's a working day (Mon-Fri, non-holiday), otherwise the next working day. */
export function snapToWorkingDay(dateStr: string, includeSaturday = false): string {
  let cur = dateStr;
  for (let i = 0; i < 30; i++) {
    if (isWorkingDay(cur, includeSaturday)) return cur;
    cur = addDays(cur, 1);
  }
  return cur;
}

/** Always returns strictly the NEXT working day after dateStr. */
export function nextWorkingDay(dateStr: string, includeSaturday: boolean): string {
  return snapToWorkingDay(addDays(dateStr, 1), includeSaturday);
}

export function getRemainingUnits(r: MarquillaRequisicion): number {
  return Math.max(0, (Number(r.cantidadSolicitada) || 0) - (Number(r.cantidadRealizada) || 0));
}

export function getEffectiveReqDate(r: MarquillaRequisicion): string {
  return (r.fechaProgramada || r.fechaSolicitud || getLocalTodayStr()).slice(0, 10);
}

/**
 * Comparator for intelligent priority ordering:
 * 1. Prioridad first
 * 2. Parcial (already in progress) before Pendiente
 * 3. Earlier original date / request date first
 * 4. Smaller remaining qty first (to maximize completed references per day)
 */
function comparePriority(a: MarquillaRequisicion, b: MarquillaRequisicion): number {
  const aPri = a.prioridad === 'Prioridad' ? 0 : 1;
  const bPri = b.prioridad === 'Prioridad' ? 0 : 1;
  if (aPri !== bPri) return aPri - bPri;

  const aPar = a.estado === 'Parcial' ? 0 : 1;
  const bPar = b.estado === 'Parcial' ? 0 : 1;
  if (aPar !== bPar) return aPar - bPar;

  const aDate = getEffectiveReqDate(a);
  const bDate = getEffectiveReqDate(b);
  if (aDate !== bDate) return aDate.localeCompare(bDate);

  const aReqDate = a.fechaSolicitud || '';
  const bReqDate = b.fechaSolicitud || '';
  if (aReqDate !== bReqDate) return aReqDate.localeCompare(bReqDate);

  return getRemainingUnits(a) - getRemainingUnits(b);
}

/**
 * Finds the earliest working day >= startDate where `units` fits within `dailyCapacity`.
 * If a single item exceeds dailyCapacity on its own, places it on the first empty day >= startDate.
 */
function allocateDay(
  startDate: string,
  units: number,
  loadByDay: Map<string, number>,
  cfg: SmartScheduleConfig
): string {
  let cursor = snapToWorkingDay(startDate, cfg.includeSaturday);
  for (let guard = 0; guard < 180; guard++) {
    const used = loadByDay.get(cursor) || 0;
    const fits = used + units <= cfg.dailyCapacity;
    const emptyDayForLargeOrder = used === 0 && units > cfg.dailyCapacity;
    if (fits || emptyDayForLargeOrder) {
      loadByDay.set(cursor, used + units);
      return cursor;
    }
    cursor = nextWorkingDay(cursor, cfg.includeSaturday);
  }
  loadByDay.set(cursor, (loadByDay.get(cursor) || 0) + units);
  return cursor;
}

/**
 * Mode A: Full intelligent rebalance from `anchorDate` (default: today).
 * - Overdue (< anchorDate) and open items >= anchorDate are ordered smartly (Prioridad -> Parcial -> antigüedad).
 * - Items scheduled strictly in the future keep their date if they don't overload it, unless pulled/cascaded.
 * - Priority items claim slots first; overflow normal items cascade smoothly to subsequent working days.
 */
export function computeFullSmartReschedule(
  openReqs: MarquillaRequisicion[],
  cfg: SmartScheduleConfig,
  anchorDate: string = getLocalTodayStr()
): RescheduleMove[] {
  const candidates = openReqs.filter((r) => r.estado !== 'Cumplido' && r.estado !== 'Cancelado');
  if (candidates.length === 0) return [];

  const sorted = [...candidates].sort(comparePriority);
  const loadByDay = new Map<string, number>();
  const moves: RescheduleMove[] = [];

  for (const r of sorted) {
    const currentDate = getEffectiveReqDate(r);
    const units = getRemainingUnits(r);
    const minDate = currentDate < anchorDate ? anchorDate : currentDate;
    const targetDate = allocateDay(minDate, units, loadByDay, cfg);

    if (targetDate !== currentDate) {
      let reason = 'Rebalanceo inteligente por capacidad diaria';
      if (currentDate < anchorDate) {
        reason = 'Reprogramada desde fecha vencida al siguiente cupo hábil';
      } else if (r.prioridad === 'Normal') {
        reason = 'Desplazada automáticamente por carga/prioridad del día';
      }
      moves.push({
        req: r,
        fromDate: currentDate,
        toDate: targetDate,
        remainingUnits: units,
        reason,
      });
    }
  }

  return moves;
}

/**
 * Mode B: Push all still-pending items on `sourceDate` (e.g. today's unfinished work!)
 * to the next available working day(s), cascading any downstream days that become overloaded.
 */
export function computePushDayPendingForward(
  openReqs: MarquillaRequisicion[],
  sourceDate: string,
  cfg: SmartScheduleConfig,
  customReason?: string
): RescheduleMove[] {
  const candidates = openReqs.filter((r) => r.estado !== 'Cumplido' && r.estado !== 'Cancelado');
  const nextDay = nextWorkingDay(sourceDate, cfg.includeSaturday);

  // Items on sourceDate (or overdue <= sourceDate) move >= nextDay; items already > sourceDate stay >= their date
  const affected = candidates.filter((r) => getEffectiveReqDate(r) >= sourceDate || getEffectiveReqDate(r) < sourceDate);
  if (affected.length === 0) return [];

  // Only touch items on <= sourceDate AND future items >= nextDay so cascades respect capacity
  const toSchedule = affected.sort((a, b) => {
    const aOnOrBefore = getEffectiveReqDate(a) <= sourceDate ? 0 : 1;
    const bOnOrBefore = getEffectiveReqDate(b) <= sourceDate ? 0 : 1;
    // Priority first globally among pushed & future items for the next day
    const aPri = a.prioridad === 'Prioridad' ? 0 : 1;
    const bPri = b.prioridad === 'Prioridad' ? 0 : 1;
    if (aPri !== bPri) return aPri - bPri;
    if (aOnOrBefore !== bOnOrBefore) return aOnOrBefore - bOnOrBefore;
    return comparePriority(a, b);
  });

  const loadByDay = new Map<string, number>();
  const moves: RescheduleMove[] = [];

  for (const r of toSchedule) {
    const currentDate = getEffectiveReqDate(r);
    const units = getRemainingUnits(r);
    const minDate = currentDate <= sourceDate ? nextDay : currentDate;
    const targetDate = allocateDay(minDate, units, loadByDay, cfg);

    if (targetDate !== currentDate) {
      moves.push({
        req: r,
        fromDate: currentDate,
        toDate: targetDate,
        remainingUnits: units,
        reason:
          customReason ||
          (currentDate <= sourceDate
            ? `Pendiente del ${sourceDate} movida automáticamente al siguiente día hábil`
            : 'Ajustada en cascada por carga reprogramada'),
      });
    }
  }

  return moves;
}

/**
 * Mode C: When a new same-day (or rush/priority) requisition is inserted on `insertedDate`,
 * reserves its units on `insertedDate` and intelligently cascades any existing pending items
 * on `insertedDate` (and downstream days if needed) that exceed daily capacity or get bumped by a Priority rush order.
 */
export function computeCascadeAfterNewRequisition(
  existingOpenReqs: MarquillaRequisicion[],
  inserted: {
    fechaProgramada: string;
    cantidadSolicitada: number;
    prioridad: 'Normal' | 'Prioridad';
    marquilla: string;
  },
  cfg: SmartScheduleConfig
): RescheduleMove[] {
  const targetDay = snapToWorkingDay(inserted.fechaProgramada, cfg.includeSaturday);
  const nextDay = nextWorkingDay(targetDay, cfg.includeSaturday);
  const open = existingOpenReqs.filter((r) => r.estado !== 'Cumplido' && r.estado !== 'Cancelado');
  if (open.length === 0) return [];

  const loadByDay = new Map<string, number>();
  // Reserve the newly inserted order's units on its target day first
  loadByDay.set(targetDay, Math.max(0, Number(inserted.cantidadSolicitada) || 0));

  const moves: RescheduleMove[] = [];
  const relevant = open
    .filter((r) => getEffectiveReqDate(r) >= targetDay)
    .sort(comparePriority);

  for (const r of relevant) {
    const currentDate = getEffectiveReqDate(r);
    const units = getRemainingUnits(r);

    // If the incoming order is Prioridad for targetDay, bump existing Normal items on targetDay if they don't fit
    // (or if incoming is Priority and capacity is tight/exceeded)
    let minDate = currentDate;
    if (
      inserted.prioridad === 'Prioridad' &&
      currentDate === targetDay &&
      r.prioridad === 'Normal' &&
      (loadByDay.get(targetDay) || 0) + units > cfg.dailyCapacity
    ) {
      minDate = nextDay;
    }

    const allocated = allocateDay(minDate, units, loadByDay, cfg);
    if (allocated !== currentDate) {
      moves.push({
        req: r,
        fromDate: currentDate,
        toDate: allocated,
        remainingUnits: units,
        reason:
          inserted.prioridad === 'Prioridad'
            ? `Reprogramada por ingreso prioritario (${inserted.marquilla})`
            : `Reprogramada por sobrecarga del día (${inserted.marquilla})`,
      });
    }
  }

  return moves;
}

