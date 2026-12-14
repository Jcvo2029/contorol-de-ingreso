"use client";
import React, { useMemo, useState, useEffect } from 'react';
import { doc, updateDoc, writeBatch } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { MarquillaArea, MarquillaProduccion, MarquillaRequisicion } from './types';
import { cleanNoteText, formatDateCO, formatMonthLabel, getLocalTodayStr, normalizeMedida, shiftMonth } from './utils';
import {
  DEFAULT_SCHEDULE_CONFIG,
  RescheduleMove,
  SmartScheduleConfig,
  computeFullSmartReschedule,
  computePushDayPendingForward,
  getColombianHolidayName,
  isWorkingDay,
  loadScheduleConfig,
  nextWorkingDay,
  saveScheduleConfig,
} from './smartSchedule';

interface Props {
  requisiciones: MarquillaRequisicion[];
  produccion: MarquillaProduccion[];
  onOpenRequisicion: (searchText: string) => void;
  onScheduleNewForDate: (fechaProgramada: string) => void;
}

const DIAS_SEMANA = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

// Punto de corte: el calendario inicia limpio ignorando todo lo anterior a su activación
const CALENDAR_CUTOFF_MS = Date.UTC(2026, 11, 11, 13, 25, 0);

function isAfterCalendarStart(item: { createdAt?: any; enCalendario?: boolean; creadoPor?: string; registradoPor?: string }): boolean {
  if (item.creadoPor === 'Importación Excel 2026' || item.registradoPor === 'Importación Excel 2026') {
    return false;
  }
  if (item.enCalendario) return true;
  const ts = item.createdAt;
  const millis =
    typeof ts?.toMillis === 'function'
      ? ts.toMillis()
      : typeof ts?.seconds === 'number'
        ? ts.seconds * 1000
        : null;
  return millis !== null && millis >= CALENDAR_CUTOFF_MS;
}

function buildMonthGrid(ym: string): Array<{ dateStr: string; dayNum: number; inMonth: boolean }> {
  const [y, m] = ym.split('-').map(Number);
  const firstOfMonth = new Date(y, m - 1, 1);
  const lastOfMonth = new Date(y, m, 0);
  const daysInMonth = lastOfMonth.getDate();

  // Monday-first weekday index (0 = Mon ... 6 = Sun)
  const startOffset = (firstOfMonth.getDay() + 6) % 7;

  const cells: Array<{ dateStr: string; dayNum: number; inMonth: boolean }> = [];

  // Leading days from previous month
  const prevMonthLast = new Date(y, m - 1, 0);
  const prevDays = prevMonthLast.getDate();
  for (let i = startOffset - 1; i >= 0; i--) {
    const d = new Date(y, m - 2, prevDays - i);
    const ds = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    cells.push({ dateStr: ds, dayNum: d.getDate(), inMonth: false });
  }

  // Current month days
  for (let day = 1; day <= daysInMonth; day++) {
    const ds = `${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    cells.push({ dateStr: ds, dayNum: day, inMonth: true });
  }

  // Trailing days to complete full weeks (35 or 42 cells)
  const remainder = cells.length % 7;
  const trailing = remainder === 0 ? 0 : 7 - remainder;
  for (let i = 1; i <= trailing; i++) {
    const d = new Date(y, m, i);
    const ds = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    cells.push({ dateStr: ds, dayNum: d.getDate(), inMonth: false });
  }

  return cells;
}

function getEffectiveDate(r: MarquillaRequisicion): string {
  return (r.fechaProgramada || r.fechaSolicitud || '').slice(0, 10);
}

export default function CalendarioTab({
  requisiciones,
  produccion,
  onOpenRequisicion,
  onScheduleNewForDate,
}: Props) {
  const today = getLocalTodayStr();
  const [currentMonth, setCurrentMonth] = useState(today.slice(0, 7)); // YYYY-MM
  const [selectedDate, setSelectedDate] = useState(today);
  const [areaFilter, setAreaFilter] = useState<'Todas' | MarquillaArea>('Todas');
  const [statusFilter, setStatusFilter] = useState<'Pendientes' | 'Todas' | 'Cumplidas'>('Todas');
  const [reschedulingId, setReschedulingId] = useState<string | null>(null);
  const [newDateInput, setNewDateInput] = useState('');
  const [savingDate, setSavingDate] = useState(false);

  // Smart scheduling config & preview modal
  const [scheduleCfg, setScheduleCfg] = useState<SmartScheduleConfig>(DEFAULT_SCHEDULE_CONFIG);
  const [capacityInput, setCapacityInput] = useState<string>(String(DEFAULT_SCHEDULE_CONFIG.dailyCapacity));
  const [previewMoves, setPreviewMoves] = useState<RescheduleMove[] | null>(null);
  const [previewTitle, setPreviewTitle] = useState('');
  const [previewEmptyInfo, setPreviewEmptyInfo] = useState<string | null>(null);
  const [applyingBatch, setApplyingBatch] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'info' | 'error'; text: string } | null>(null);

  // Drag & Drop state
  const [draggingReqId, setDraggingReqId] = useState<string | null>(null);
  const [dragOverDate, setDragOverDate] = useState<string | null>(null);

  const showToast = (type: 'success' | 'info' | 'error', text: string) => {
    setToast({ type, text });
    setTimeout(() => {
      setToast((cur) => (cur?.text === text ? null : cur));
    }, 4500);
  };

  useEffect(() => {
    const loaded = loadScheduleConfig();
    setScheduleCfg(loaded);
    setCapacityInput(String(loaded.dailyCapacity));
  }, []);

  const updateCfg = (patch: Partial<SmartScheduleConfig>) => {
    setScheduleCfg((prev) => {
      const next = { ...prev, ...patch };
      saveScheduleConfig(next);
      return next;
    });
  };

  const calendarReqs = useMemo(
    () => requisiciones.filter((r) => isAfterCalendarStart(r)),
    [requisiciones]
  );

  const calendarProd = useMemo(
    () => produccion.filter((p) => isAfterCalendarStart(p)),
    [produccion]
  );

  const filteredReqs = useMemo(() => {
    return calendarReqs.filter((r) => {
      if (r.estado === 'Cancelado') return false;
      if (areaFilter !== 'Todas' && r.area !== areaFilter) return false;
      if (statusFilter === 'Pendientes' && r.estado === 'Cumplido') return false;
      if (statusFilter === 'Cumplidas' && r.estado !== 'Cumplido') return false;
      return true;
    });
  }, [calendarReqs, areaFilter, statusFilter]);

  // Group requisitions by scheduled date (YYYY-MM-DD)
  const reqsByDate = useMemo(() => {
    const map = new Map<string, MarquillaRequisicion[]>();
    filteredReqs.forEach((r) => {
      const ds = getEffectiveDate(r);
      if (!ds) return;
      if (!map.has(ds)) map.set(ds, []);
      map.get(ds)!.push(r);
    });
    // Sort each day's list: Pendiente/Parcial first, then Prioridad, then alphabetical
    map.forEach((list) => {
      list.sort((a, b) => {
        const aDone = a.estado === 'Cumplido' ? 1 : 0;
        const bDone = b.estado === 'Cumplido' ? 1 : 0;
        if (aDone !== bDone) return aDone - bDone;
        const aPri = a.prioridad === 'Prioridad' ? 0 : 1;
        const bPri = b.prioridad === 'Prioridad' ? 0 : 1;
        if (aPri !== bPri) return aPri - bPri;
        return (a.marquilla || '').localeCompare(b.marquilla || '');
      });
    });
    return map;
  }, [filteredReqs]);

  // Group daily production by date
  const prodByDate = useMemo(() => {
    const map = new Map<string, MarquillaProduccion[]>();
    calendarProd.forEach((p) => {
      if (areaFilter !== 'Todas' && p.area !== areaFilter) return;
      const ds = (p.fecha || '').slice(0, 10);
      if (!ds) return;
      if (!map.has(ds)) map.set(ds, []);
      map.get(ds)!.push(p);
    });
    return map;
  }, [calendarProd, areaFilter]);

  // Overdue open requisitions (across any date < today)
  const overdueReqs = useMemo(() => {
    return calendarReqs
      .filter((r) => {
        if (r.estado === 'Cumplido' || r.estado === 'Cancelado') return false;
        if (areaFilter !== 'Todas' && r.area !== areaFilter) return false;
        const ds = getEffectiveDate(r);
        return Boolean(ds) && ds < today;
      })
      .sort((a, b) => getEffectiveDate(a).localeCompare(getEffectiveDate(b)));
  }, [calendarReqs, areaFilter, today]);

  // Monthly metrics
  const monthStats = useMemo(() => {
    let totalItems = 0;
    let pendientesItems = 0;
    let unidadesPendientes = 0;
    let prioridadPendientes = 0;
    let paraHoy = 0;

    calendarReqs.forEach((r) => {
      if (r.estado === 'Cancelado') return;
      if (areaFilter !== 'Todas' && r.area !== areaFilter) return;
      const ds = getEffectiveDate(r);
      const isOpen = r.estado !== 'Cumplido';
      if (ds === today && isOpen) paraHoy++;
      if (!ds.startsWith(currentMonth)) return;
      totalItems++;
      if (isOpen) {
        pendientesItems++;
        unidadesPendientes += Math.max(0, (r.cantidadSolicitada || 0) - (r.cantidadRealizada || 0));
        if (r.prioridad === 'Prioridad') prioridadPendientes++;
      }
    });

    return { totalItems, pendientesItems, unidadesPendientes, prioridadPendientes, paraHoy };
  }, [calendarReqs, areaFilter, currentMonth, today]);

  const monthCells = useMemo(() => buildMonthGrid(currentMonth), [currentMonth]);
  const selectedDayReqs = reqsByDate.get(selectedDate) || [];
  const selectedDayProd = prodByDate.get(selectedDate) || [];
  const selectedDayTotalFaltante = selectedDayReqs.reduce(
    (sum, r) => sum + (r.estado === 'Cumplido' ? 0 : Math.max(0, (r.cantidadSolicitada || 0) - (r.cantidadRealizada || 0))),
    0
  );
  const selectedDayTotalProd = selectedDayProd.reduce((sum, p) => sum + (Number(p.cantidad) || 0), 0);

  const handleGoToday = () => {
    setCurrentMonth(today.slice(0, 7));
    setSelectedDate(today);
  };

  const handleShiftMonth = (delta: number) => {
    const next = shiftMonth(currentMonth, delta);
    setCurrentMonth(next);
    if (!selectedDate.startsWith(next)) {
      setSelectedDate(`${next}-01`);
    }
  };

  const handleSaveReschedule = async (reqItem: MarquillaRequisicion) => {
    if (!newDateInput) return;
    setSavingDate(true);
    try {
      const prevDate = getEffectiveDate(reqItem);
      await updateDoc(doc(db, 'marquillas_requisiciones', reqItem.id), {
        fechaProgramada: newDateInput,
        fechaProgramadaOriginal: reqItem.fechaProgramadaOriginal || prevDate,
        reprogramadoMotivo: 'Reprogramada manualmente desde Calendario',
      });
      setReschedulingId(null);
      setNewDateInput('');
      showToast('success', `${reqItem.marquilla} reprogramada al ${formatDateCO(newDateInput)}.`);
    } catch (err: any) {
      showToast('error', 'Error reprogramando fecha: ' + (err.message || 'Error'));
    } finally {
      setSavingDate(false);
    }
  };

  const handleDropOnDate = async (targetDate: string, reqIdFromTransfer?: string) => {
    const reqId = reqIdFromTransfer || draggingReqId;
    setDraggingReqId(null);
    setDragOverDate(null);
    if (!reqId) return;

    const holiday = getColombianHolidayName(targetDate);
    if (!isWorkingDay(targetDate)) {
      showToast(
        'error',
        holiday
          ? `No se puede programar en festivo (${holiday} - ${formatDateCO(targetDate)}).`
          : `El ${formatDateCO(targetDate)} es fin de semana. Elige un día hábil (Lunes a Viernes).`
      );
      return;
    }

    const reqItem = calendarReqs.find((r) => r.id === reqId);
    if (!reqItem || reqItem.estado === 'Cumplido') return;
    const prevDate = getEffectiveDate(reqItem);
    if (prevDate === targetDate) return;

    try {
      await updateDoc(doc(db, 'marquillas_requisiciones', reqItem.id), {
        fechaProgramada: targetDate,
        fechaProgramadaOriginal: reqItem.fechaProgramadaOriginal || prevDate,
        reprogramadoMotivo: 'Movida en Calendario (arrastrar y soltar)',
      });
      setSelectedDate(targetDate);
      showToast('success', `${reqItem.marquilla} movida del ${formatDateCO(prevDate)} al ${formatDateCO(targetDate)}.`);
    } catch (err: any) {
      showToast('error', 'Error moviendo requisición: ' + (err.message || 'Error'));
    }
  };

  const openSmartRebalancePreview = () => {
    const moves = computeFullSmartReschedule(calendarReqs, scheduleCfg, today);
    setPreviewTitle('Reorganización Inteligente de Pendientes');
    if (moves.length === 0) {
      setPreviewMoves([]);
      setPreviewEmptyInfo(
        'Tu programación actual ya está equilibrada dentro de la capacidad diaria y no tiene fechas vencidas.'
      );
      return;
    }
    setPreviewEmptyInfo(null);
    setPreviewMoves(moves);
  };

  const openPushDayPreview = (dayStr: string) => {
    const moves = computePushDayPendingForward(calendarReqs, dayStr, scheduleCfg);
    setPreviewTitle(
      `Desplazar pendientes del ${formatDateCO(dayStr)} → desde ${formatDateCO(nextWorkingDay(dayStr, scheduleCfg.includeSaturday))}`
    );
    if (moves.length === 0) {
      setPreviewMoves([]);
      setPreviewEmptyInfo(`No hay requisiciones pendientes para mover en el ${formatDateCO(dayStr)}.`);
      return;
    }
    setPreviewEmptyInfo(null);
    setPreviewMoves(moves);
  };

  const handleApplyBatchMoves = async () => {
    if (!previewMoves || previewMoves.length === 0) return;
    setApplyingBatch(true);
    try {
      const count = previewMoves.length;
      const batch = writeBatch(db);
      for (const m of previewMoves) {
        batch.update(doc(db, 'marquillas_requisiciones', m.req.id), {
          fechaProgramada: m.toDate,
          fechaProgramadaOriginal: m.req.fechaProgramadaOriginal || m.fromDate,
          reprogramadoMotivo: m.reason,
        });
      }
      await batch.commit();
      setPreviewMoves(null);
      setPreviewEmptyInfo(null);
      showToast(
        'success',
        `Listo: se reprogramaron ${count} ${count === 1 ? 'requisición pendiente' : 'requisiciones pendientes'} en tu calendario.`
      );
    } catch (err: any) {
      showToast('error', 'Error aplicando reprogramación: ' + (err.message || 'Error'));
    } finally {
      setApplyingBatch(false);
    }
  };

  const getChipClass = (r: MarquillaRequisicion, ds: string) => {
    if (r.estado === 'Cumplido') return 'cal-chip-done';
    if (r.prioridad === 'Prioridad' || ds < today) return 'cal-chip-urgent';
    if (r.estado === 'Parcial') return 'cal-chip-partial';
    return 'cal-chip-pending';
  };

  return (
    <div className="mq-card">
      {/* In-app Toast Notification */}
      {toast && (
        <div
          style={{
            position: 'fixed',
            bottom: '24px',
            right: '24px',
            zIndex: 3500,
            maxWidth: '420px',
            background: toast.type === 'error' ? '#fef2f2' : toast.type === 'info' ? '#eff6ff' : '#ecfdf5',
            border: `1px solid ${toast.type === 'error' ? '#fca5a5' : toast.type === 'info' ? '#93c5fd' : '#6ee7b7'}`,
            color: toast.type === 'error' ? '#991b1b' : toast.type === 'info' ? '#1e40af' : '#065f46',
            borderRadius: '12px',
            padding: '12px 16px',
            boxShadow: '0 12px 30px rgba(15, 23, 42, 0.16)',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            fontSize: '0.86rem',
            fontWeight: 600,
          }}
        >
          <i
            className={`fa-solid ${
              toast.type === 'error'
                ? 'fa-circle-exclamation'
                : toast.type === 'info'
                  ? 'fa-circle-info'
                  : 'fa-circle-check'
            }`}
          ></i>
          <span style={{ flex: 1 }}>{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit', fontSize: '0.9rem' }}
          >
            <i className="fa-solid fa-xmark"></i>
          </button>
        </div>
      )}

      <div className="mq-card-header">
        <h3>
          <i className="fa-regular fa-calendar-days" style={{ color: '#0f766e' }}></i>
          Calendario de Programación de Marquillas
        </h3>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            className="mq-btn mq-btn-indigo"
            onClick={openSmartRebalancePreview}
            title="Reordena automáticamente pendientes y atrasadas según prioridad y capacidad diaria"
          >
            <i className="fa-solid fa-wand-magic-sparkles"></i> Reprogramar Inteligente
          </button>
          <button type="button" className="mq-btn" onClick={handleGoToday}>
            <i className="fa-solid fa-calendar-day" style={{ color: '#0f766e' }}></i> Hoy
          </button>
          <button
            type="button"
            className="mq-btn mq-btn-primary"
            onClick={() => onScheduleNewForDate(selectedDate)}
          >
            <i className="fa-solid fa-plus"></i> Programar
          </button>
        </div>
      </div>

      {/* Smart Capacity Config Bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px',
          background: '#f8fafc',
          border: '1px solid #cbd5e1',
          borderRadius: '10px',
          padding: '10px 14px',
          marginBottom: '14px',
          fontSize: '0.82rem',
          color: '#334155',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <span style={{ fontWeight: 700, color: '#0f172a' }}>
            <i className="fa-solid fa-sliders" style={{ color: '#0f766e', marginRight: '6px' }}></i>
            Capacidad diaria:
          </span>
          <input
            type="number"
            min="100"
            step="500"
            value={capacityInput}
            onChange={(e) => {
              const raw = e.target.value;
              setCapacityInput(raw);
              const v = Number(raw);
              if (raw.trim() !== '' && Number.isFinite(v) && v >= 100) {
                updateCfg({ dailyCapacity: Math.round(v) });
              }
            }}
            onBlur={() => {
              const v = Number(capacityInput);
              if (!capacityInput.trim() || !Number.isFinite(v) || v < 100) {
                const fallback = Math.max(100, scheduleCfg.dailyCapacity || DEFAULT_SCHEDULE_CONFIG.dailyCapacity);
                setCapacityInput(String(fallback));
              } else {
                const rounded = Math.round(v);
                setCapacityInput(String(rounded));
                updateCfg({ dailyCapacity: rounded });
              }
            }}
            style={{
              width: '110px',
              padding: '4px 8px',
              borderRadius: '7px',
              border: '1px solid #cbd5e1',
              fontWeight: 700,
              color: '#0f172a',
              background: 'white',
            }}
          />
          <span>uds/día</span>
          <span
            className="mq-badge badge-parcial"
            style={{ marginLeft: '6px' }}
            title="La reprogramación inteligente excluye sábados, domingos y festivos oficiales de Colombia"
          >
            <i className="fa-regular fa-calendar-xmark"></i> Lunes a Viernes (sin sábados, domingos ni festivos)
          </span>
        </div>
        <div style={{ fontSize: '0.78rem', color: '#475569' }}>
          Orden inteligente: <strong>1° Prioridad</strong> → <strong>2° Parciales</strong> → <strong>3° Más antiguas</strong>
        </div>
      </div>

      {/* Summary Strip */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
          gap: '12px',
          marginBottom: '16px',
        }}
      >
        <div style={{ background: '#0f172a', color: 'white', borderRadius: '10px', padding: '12px 16px' }}>
          <div style={{ fontSize: '0.72rem', color: '#cbd5e1', fontWeight: 700, textTransform: 'uppercase' }}>
            Pendientes {formatMonthLabel(currentMonth)}
          </div>
          <div style={{ fontSize: '1.3rem', fontWeight: 800, color: '#CFE114' }}>
            {monthStats.pendientesItems} {monthStats.pendientesItems === 1 ? 'ítem' : 'ítems'}
          </div>
          <div style={{ fontSize: '0.76rem', color: '#cbd5e1' }}>
            {monthStats.unidadesPendientes.toLocaleString('es-CO')} uds por producir
          </div>
        </div>

        <div
          style={{
            background: overdueReqs.length > 0 ? '#fef2f2' : '#f8fafc',
            border: `1px solid ${overdueReqs.length > 0 ? '#fecaca' : '#e2e8f0'}`,
            borderRadius: '10px',
            padding: '12px 16px',
          }}
        >
          <div
            style={{
              fontSize: '0.72rem',
              color: overdueReqs.length > 0 ? '#b91c1c' : '#475569',
              fontWeight: 700,
              textTransform: 'uppercase',
            }}
          >
            Atrasadas (Fecha vencida)
          </div>
          <div
            style={{
              fontSize: '1.3rem',
              fontWeight: 800,
              color: overdueReqs.length > 0 ? '#dc2626' : '#059669',
            }}
          >
            {overdueReqs.length}
          </div>
          <div style={{ fontSize: '0.76rem', color: '#475569' }}>
            {overdueReqs.length > 0 ? 'Requieren atención o reprogramación' : 'Al día con la programación'}
          </div>
        </div>

        <div style={{ background: '#f0fdfa', border: '1px solid #99f6e4', borderRadius: '10px', padding: '12px 16px' }}>
          <div style={{ fontSize: '0.72rem', color: '#0f766e', fontWeight: 700, textTransform: 'uppercase' }}>
            Programadas para Hoy
          </div>
          <div style={{ fontSize: '1.3rem', fontWeight: 800, color: '#115e59' }}>{monthStats.paraHoy}</div>
          <div style={{ fontSize: '0.76rem', color: '#475569' }}>{formatDateCO(today)}</div>
        </div>

        <div style={{ background: '#fff7ed', border: '1px solid #fed7aa', borderRadius: '10px', padding: '12px 16px' }}>
          <div style={{ fontSize: '0.72rem', color: '#c2410c', fontWeight: 700, textTransform: 'uppercase' }}>
            Con Prioridad este mes
          </div>
          <div style={{ fontSize: '1.3rem', fontWeight: 800, color: '#9a3412' }}>{monthStats.prioridadPendientes}</div>
          <div style={{ fontSize: '0.76rem', color: '#475569' }}>Entrega directa sugerida</div>
        </div>
      </div>

      {/* Overdue Quick Bar */}
      {overdueReqs.length > 0 && (
        <div
          style={{
            background: '#fef2f2',
            border: '1px solid #fecaca',
            borderRadius: '10px',
            padding: '10px 14px',
            marginBottom: '16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '8px',
            fontSize: '0.83rem',
            color: '#991b1b',
          }}
        >
          <div>
            <i className="fa-solid fa-triangle-exclamation" style={{ marginRight: '7px' }}></i>
            Tienes <strong>{overdueReqs.length}</strong> {overdueReqs.length === 1 ? 'requisición pendiente' : 'requisiciones pendientes'} con fecha programada anterior a hoy.
          </div>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {overdueReqs.slice(0, 4).map((r) => {
              const ds = getEffectiveDate(r);
              return (
                <button
                  key={r.id}
                  type="button"
                  className="mq-btn mq-btn-sm"
                  style={{ borderColor: '#fca5a5', color: '#991b1b', background: 'white' }}
                  onClick={() => {
                    setCurrentMonth(ds.slice(0, 7));
                    setSelectedDate(ds);
                  }}
                >
                  {r.marquilla} ({formatDateCO(ds)})
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Calendar Controls & Filters */}
      <div className="mq-toolbar" style={{ justifyContent: 'space-between' }}>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
          <button
            type="button"
            className="mq-btn mq-btn-sm"
            onClick={() => handleShiftMonth(-1)}
            title="Mes anterior"
          >
            <i className="fa-solid fa-chevron-left"></i>
          </button>
          <span
            style={{
              minWidth: '160px',
              textAlign: 'center',
              fontWeight: 800,
              fontSize: '1.02rem',
              color: '#0f172a',
            }}
          >
            {formatMonthLabel(currentMonth)}
          </span>
          <button
            type="button"
            className="mq-btn mq-btn-sm"
            onClick={() => handleShiftMonth(1)}
            title="Mes siguiente"
          >
            <i className="fa-solid fa-chevron-right"></i>
          </button>
        </div>

        <div className="mq-pills">
          {(['Todas', 'Toalla', 'Hamaca', 'Maquila / Otras'] as const).map((a) => (
            <button
              key={a}
              type="button"
              className={`mq-pill ${areaFilter === a ? 'active' : ''}`}
              onClick={() => setAreaFilter(a)}
            >
              {a}
            </button>
          ))}
        </div>

        <div className="mq-pills">
          {(
            [
              ['Todas', 'Estado: Todas'],
              ['Pendientes', 'Solo Pendientes'],
              ['Cumplidas', 'Cumplidas'],
            ] as const
          ).map(([val, lbl]) => (
            <button
              key={val}
              type="button"
              className={`mq-pill ${statusFilter === val ? 'active' : ''}`}
              onClick={() => setStatusFilter(val)}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      {/* Legend */}
      <div
        style={{
          display: 'flex',
          gap: '14px',
          flexWrap: 'wrap',
          fontSize: '0.76rem',
          color: '#475569',
          marginBottom: '12px',
          alignItems: 'center',
        }}
      >
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
          <span className="cal-legend-dot" style={{ background: '#dc2626' }}></span> Prioridad / Atrasada
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
          <span className="cal-legend-dot" style={{ background: '#d97706' }}></span> Pendiente
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
          <span className="cal-legend-dot" style={{ background: '#0284c7' }}></span> Parcial (en abono)
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
          <span className="cal-legend-dot" style={{ background: '#059669' }}></span> Cumplida
        </span>
        <span style={{ marginLeft: 'auto', fontSize: '0.75rem', color: '#0f766e', fontWeight: 600 }}>
          <i className="fa-solid fa-up-down-left-right" style={{ marginRight: '5px' }}></i>
          Arrastra y suelta cualquier pendiente sobre otro día hábil para reprogramarla
        </span>
      </div>

      {/* Main Split: Calendar Grid + Selected Day Agenda */}
      <div className="cal-layout">
        <div className="cal-grid-wrap">
          <div className="cal-weekdays">
            {DIAS_SEMANA.map((d) => (
              <div key={d} className="cal-weekday-cell">
                {d}
              </div>
            ))}
          </div>

          <div className="cal-days-grid">
            {monthCells.map((cell) => {
              const dayReqs = reqsByDate.get(cell.dateStr) || [];
              const dayProd = prodByDate.get(cell.dateStr) || [];
              const isToday = cell.dateStr === today;
              const isSelected = cell.dateStr === selectedDate;
              const holidayName = getColombianHolidayName(cell.dateStr);
              const nonWorking = !isWorkingDay(cell.dateStr);
              const dayPendingUds = dayReqs.reduce(
                (s, r) => s + (r.estado === 'Cumplido' ? 0 : Math.max(0, (r.cantidadSolicitada || 0) - (r.cantidadRealizada || 0))),
                0
              );
              const dayProdUds = dayProd.reduce((s, p) => s + (Number(p.cantidad) || 0), 0);

              const isDragTarget = dragOverDate === cell.dateStr && Boolean(draggingReqId);
              const dropClass = isDragTarget ? (nonWorking ? 'drop-blocked' : 'drop-valid') : '';

              return (
                <div
                  key={cell.dateStr}
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    setSelectedDate(cell.dateStr);
                    if (!cell.inMonth) setCurrentMonth(cell.dateStr.slice(0, 7));
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedDate(cell.dateStr);
                      if (!cell.inMonth) setCurrentMonth(cell.dateStr.slice(0, 7));
                    }
                  }}
                  onDragOver={(e) => {
                    if (!draggingReqId) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = nonWorking ? 'none' : 'move';
                    if (dragOverDate !== cell.dateStr) setDragOverDate(cell.dateStr);
                  }}
                  onDragLeave={() => {
                    if (dragOverDate === cell.dateStr) setDragOverDate(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const transferredId = e.dataTransfer.getData('text/plain');
                    handleDropOnDate(cell.dateStr, transferredId || undefined);
                  }}
                  className={`cal-day-cell ${!cell.inMonth ? 'out-month' : ''} ${nonWorking ? 'non-working' : ''} ${holidayName ? 'is-holiday' : ''} ${isToday ? 'is-today' : ''} ${isSelected ? 'is-selected' : ''} ${dropClass}`}
                  title={holidayName ? `Festivo Colombia: ${holidayName}` : undefined}
                >
                  <div className="cal-day-top">
                    <span className={`cal-day-num ${isToday ? 'today-badge' : ''}`}>{cell.dayNum}</span>
                    {holidayName ? (
                      <span className="cal-holiday-pill" title={holidayName}>
                        Festivo
                      </span>
                    ) : dayPendingUds > 0 ? (
                      <span className="cal-day-uds" title="Unidades pendientes programadas">
                        {dayPendingUds.toLocaleString('es-CO')} uds
                      </span>
                    ) : dayProdUds > 0 ? (
                      <span className="cal-day-uds done" title="Unidades producidas ese día">
                        ✓ {dayProdUds.toLocaleString('es-CO')}
                      </span>
                    ) : null}
                  </div>
                  {holidayName && (
                    <div className="cal-holiday-name" title={holidayName}>
                      {holidayName}
                    </div>
                  )}

                  <div className="cal-chips-list">
                    {dayReqs.slice(0, 3).map((r) => {
                      const falt = Math.max(0, (r.cantidadSolicitada || 0) - (r.cantidadRealizada || 0));
                      const canDrag = r.estado !== 'Cumplido';
                      return (
                        <div
                          key={r.id}
                          draggable={canDrag}
                          onDragStart={(e) => {
                            if (!canDrag) return;
                            e.stopPropagation();
                            e.dataTransfer.setData('text/plain', r.id);
                            e.dataTransfer.effectAllowed = 'move';
                            setDraggingReqId(r.id);
                          }}
                          onDragEnd={() => {
                            setDraggingReqId(null);
                            setDragOverDate(null);
                          }}
                          className={`cal-chip ${getChipClass(r, cell.dateStr)} ${canDrag ? 'is-draggable' : ''} ${draggingReqId === r.id ? 'is-dragging' : ''}`}
                          title={`${r.marquilla} (${r.area}) — ${r.estado} — ${r.estado === 'Cumplido' ? r.cantidadSolicitada : falt} uds${canDrag ? ' (arrastra para reprogramar)' : ''}`}
                        >
                          {r.prioridad === 'Prioridad' && r.estado !== 'Cumplido' && '⚡ '}
                          {r.marquilla}
                        </div>
                      );
                    })}
                    {dayReqs.length > 3 && (
                      <div className="cal-chip-more">+{dayReqs.length - 3} más</div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Selected Day Detail Sidebar */}
        <div className="cal-agenda-panel">
          <div className="cal-agenda-header">
            <div>
              <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#0f766e', textTransform: 'uppercase' }}>
                Programación del Día
              </div>
              <div style={{ fontSize: '1.08rem', fontWeight: 800, color: '#0f172a' }}>
                {formatDateCO(selectedDate)}
                {selectedDate === today && (
                  <span className="mq-badge badge-cumplido" style={{ marginLeft: '8px' }}>
                    Hoy
                  </span>
                )}
              </div>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
              fontSize: '0.8rem',
              color: '#334155',
              padding: '9px 11px',
              background: selectedDayTotalFaltante > scheduleCfg.dailyCapacity ? '#fef2f2' : '#f8fafc',
              borderRadius: '8px',
              border: `1px solid ${selectedDayTotalFaltante > scheduleCfg.dailyCapacity ? '#fecaca' : '#e2e8f0'}`,
              marginBottom: '12px',
            }}
          >
            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
              <span>
                Programadas: <strong>{selectedDayReqs.length}</strong>
              </span>
              <span>
                Pendientes:{' '}
                <strong style={{ color: selectedDayTotalFaltante > scheduleCfg.dailyCapacity ? '#dc2626' : '#b45309' }}>
                  {selectedDayTotalFaltante.toLocaleString('es-CO')} / {scheduleCfg.dailyCapacity.toLocaleString('es-CO')} uds
                </strong>
              </span>
              {selectedDayTotalProd > 0 && (
                <span>
                  Producidas: <strong style={{ color: '#059669' }}>{selectedDayTotalProd.toLocaleString('es-CO')} uds</strong>
                </span>
              )}
            </div>

            {selectedDayTotalFaltante > 0 && (
              <button
                type="button"
                className="mq-btn mq-btn-sm"
                style={{
                  borderColor: '#6366f1',
                  color: '#4338ca',
                  background: '#eef2ff',
                  justifyContent: 'center',
                }}
                onClick={() => openPushDayPreview(selectedDate)}
                title="Pasa todas las pendientes de este día (incluyendo las del mismo día) al siguiente día hábil en cascada"
              >
                <i className="fa-solid fa-forward"></i> Pasar pendientes de este día →{' '}
                {formatDateCO(nextWorkingDay(selectedDate, scheduleCfg.includeSaturday))}
              </button>
            )}
          </div>

          {selectedDayReqs.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {selectedDayReqs.map((r) => {
                const faltante = Math.max(0, (r.cantidadSolicitada || 0) - (r.cantidadRealizada || 0));
                const isOverdue = r.estado !== 'Cumplido' && selectedDate < today;
                const isRescheduling = reschedulingId === r.id;

                return (
                  <div
                    key={r.id}
                    draggable={r.estado !== 'Cumplido'}
                    onDragStart={(e) => {
                      if (r.estado === 'Cumplido') return;
                      e.dataTransfer.setData('text/plain', r.id);
                      e.dataTransfer.effectAllowed = 'move';
                      setDraggingReqId(r.id);
                    }}
                    onDragEnd={() => {
                      setDraggingReqId(null);
                      setDragOverDate(null);
                    }}
                    className={`cal-agenda-card ${r.estado === 'Cumplido' ? 'done' : isOverdue ? 'overdue' : ''} ${r.estado !== 'Cumplido' ? 'is-draggable' : ''}`}
                    title={r.estado !== 'Cumplido' ? 'También puedes arrastrar esta tarjeta hacia un día del calendario' : undefined}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '6px' }}>
                      <div style={{ fontWeight: 700, color: '#0f172a', fontSize: '0.88rem' }}>
                        {r.marquilla}
                      </div>
                      <span
                        className={`mq-badge ${
                          r.estado === 'Cumplido'
                            ? 'badge-cumplido'
                            : r.estado === 'Parcial'
                              ? 'badge-parcial'
                              : 'badge-pendiente'
                        }`}
                      >
                        {r.estado}
                      </span>
                    </div>

                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '5px', alignItems: 'center' }}>
                      <span
                        className={`mq-badge ${
                          r.area === 'Toalla'
                            ? 'badge-toalla'
                            : r.area === 'Hamaca'
                              ? 'badge-hamaca'
                              : 'badge-maquila'
                        }`}
                      >
                        {r.area}
                      </span>
                      {r.prioridad === 'Prioridad' && (
                        <span className="mq-badge badge-prioridad">
                          <i className="fa-solid fa-bolt"></i> Prioridad
                        </span>
                      )}
                      {r.fechaProgramadaOriginal && r.fechaProgramadaOriginal !== getEffectiveDate(r) && (
                        <span
                          className="mq-badge badge-parcial"
                          title={`Original: ${formatDateCO(r.fechaProgramadaOriginal)}${r.reprogramadoMotivo ? ` • ${r.reprogramadoMotivo}` : ''}`}
                        >
                          <i className="fa-solid fa-arrows-rotate"></i> Reprogramada
                        </span>
                      )}
                      {r.medida && (
                        <span style={{ fontSize: '0.76rem', color: '#475569', fontWeight: 600 }}>
                          {normalizeMedida(r.medida)}
                        </span>
                      )}
                      {r.lote && (
                        <span style={{ fontSize: '0.76rem', color: '#475569' }}>Lote: {r.lote}</span>
                      )}
                    </div>

                    <div style={{ fontSize: '0.8rem', color: '#334155', marginTop: '6px' }}>
                      Solicitada: <strong>{(r.cantidadSolicitada || 0).toLocaleString('es-CO')}</strong> • Realizada:{' '}
                      <strong style={{ color: '#059669' }}>{(r.cantidadRealizada || 0).toLocaleString('es-CO')}</strong>
                      {faltante > 0 && (
                        <>
                          {' '}
                          • Faltan: <strong style={{ color: '#b45309' }}>{faltante.toLocaleString('es-CO')}</strong>
                        </>
                      )}
                    </div>

                    {r.observacion && (
                      <div style={{ fontSize: '0.76rem', color: '#475569', fontStyle: 'italic', marginTop: '4px' }}>
                        {cleanNoteText(r.observacion)}
                      </div>
                    )}

                    {r.estado !== 'Cumplido' && (
                      <div style={{ marginTop: '8px', paddingTop: '8px', borderTop: '1px solid #e2e8f0' }}>
                        {isRescheduling ? (
                          <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                            <input
                              type="date"
                              value={newDateInput}
                              onChange={(e) => setNewDateInput(e.target.value)}
                              style={{
                                padding: '4px 8px',
                                borderRadius: '6px',
                                border: '1px solid #cbd5e1',
                                fontSize: '0.8rem',
                              }}
                            />
                            <button
                              type="button"
                              className="mq-btn mq-btn-sm mq-btn-success"
                              disabled={savingDate || !newDateInput}
                              onClick={() => handleSaveReschedule(r)}
                            >
                              {savingDate ? '...' : 'Guardar'}
                            </button>
                            <button
                              type="button"
                              className="mq-btn mq-btn-sm"
                              onClick={() => setReschedulingId(null)}
                            >
                              Cancelar
                            </button>
                          </div>
                        ) : (
                          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className="mq-btn mq-btn-sm mq-btn-success"
                              onClick={() => onOpenRequisicion(r.lote || r.marquilla)}
                              title="Ir a Requisiciones para abonar o completar esta marquilla"
                            >
                              <i className="fa-solid fa-play"></i> Producir / Abonar
                            </button>
                            <button
                              type="button"
                              className="mq-btn mq-btn-sm"
                              onClick={() => {
                                setReschedulingId(r.id);
                                setNewDateInput(getEffectiveDate(r) || today);
                              }}
                              title="Mover a otra fecha programada"
                            >
                              <i className="fa-regular fa-calendar"></i> Reprogramar
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="mq-empty-state" style={{ padding: '24px 16px' }}>
              <i className="fa-regular fa-calendar-check" style={{ fontSize: '1.5rem', color: '#475569' }}></i>
              <div style={{ fontWeight: 700, color: '#0f172a', fontSize: '0.9rem' }}>
                Sin requisiciones programadas para este día
              </div>
              <div style={{ fontSize: '0.8rem', color: '#475569' }}>
                Selecciona otra fecha en el calendario o programa una nueva requisición aquí.
              </div>
            </div>
          )}

          {/* Production already logged on this day */}
          {selectedDayProd.length > 0 && (
            <div style={{ marginTop: '16px', paddingTop: '14px', borderTop: '1px solid #e2e8f0' }}>
              <div
                style={{
                  fontSize: '0.76rem',
                  fontWeight: 700,
                  color: '#0f766e',
                  textTransform: 'uppercase',
                  marginBottom: '8px',
                }}
              >
                <i className="fa-solid fa-check-double" style={{ marginRight: '5px' }}></i>
                Producido este día ({selectedDayProd.length} {selectedDayProd.length === 1 ? 'ítem' : 'ítems'} •{' '}
                {selectedDayTotalProd.toLocaleString('es-CO')} uds)
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {selectedDayProd.map((p) => (
                  <div
                    key={p.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '6px 10px',
                      background: '#f0fdf4',
                      border: '1px solid #bbf7d0',
                      borderRadius: '8px',
                      fontSize: '0.78rem',
                    }}
                  >
                    <span style={{ fontWeight: 600, color: '#14532d' }}>
                      {p.marquilla} {p.medida ? `(${normalizeMedida(p.medida)})` : ''}
                    </span>
                    <strong style={{ color: '#047857', whiteSpace: 'nowrap' }}>
                      {(p.cantidad || 0).toLocaleString('es-CO')} uds
                    </strong>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Smart Reschedule Preview Modal */}
      {previewMoves !== null && (
        <div className="mq-modal-overlay" onClick={() => !applyingBatch && setPreviewMoves(null)}>
          <div className="mq-modal-content" style={{ maxWidth: '620px' }} onClick={(e) => e.stopPropagation()}>
            <div className="mq-modal-header">
              <h3>
                <i className="fa-solid fa-wand-magic-sparkles" style={{ color: '#4f46e5', marginRight: '8px' }}></i>
                {previewTitle}
              </h3>
              <button
                type="button"
                className="mq-btn mq-btn-sm"
                onClick={() => setPreviewMoves(null)}
                disabled={applyingBatch}
              >
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>

            {previewMoves.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '16px 8px 8px 8px' }}>
                <div
                  style={{
                    width: '56px',
                    height: '56px',
                    borderRadius: '50%',
                    background: '#ecfdf5',
                    color: '#059669',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '1.5rem',
                    marginBottom: '12px',
                    border: '1px solid #a7f3d0',
                  }}
                >
                  <i className="fa-solid fa-circle-check"></i>
                </div>
                <div style={{ fontWeight: 800, fontSize: '1.04rem', color: '#0f172a', marginBottom: '6px' }}>
                  Programación al día
                </div>
                <p style={{ fontSize: '0.86rem', color: '#475569', margin: '0 auto 16px auto', maxWidth: '440px', lineHeight: 1.5 }}>
                  {previewEmptyInfo}
                </p>

                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'center',
                    gap: '16px',
                    flexWrap: 'wrap',
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    borderRadius: '10px',
                    padding: '10px 14px',
                    fontSize: '0.82rem',
                    color: '#334155',
                    marginBottom: '18px',
                  }}
                >
                  <span>
                    Capacidad diaria: <strong>{scheduleCfg.dailyCapacity.toLocaleString('es-CO')} uds</strong>
                  </span>
                  <span>
                    Vencidas: <strong style={{ color: '#059669' }}>{overdueReqs.length}</strong>
                  </span>
                  <span>
                    Pendientes hoy: <strong>{monthStats.paraHoy}</strong>
                  </span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  {monthStats.paraHoy > 0 && (
                    <button
                      type="button"
                      className="mq-btn mq-btn-indigo"
                      onClick={() => openPushDayPreview(today)}
                    >
                      <i className="fa-solid fa-forward"></i> Pasar pendientes de hoy →{' '}
                      {formatDateCO(nextWorkingDay(today, scheduleCfg.includeSaturday))}
                    </button>
                  )}
                  <button type="button" className="mq-btn mq-btn-primary" onClick={() => setPreviewMoves(null)}>
                    Entendido
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div
                  style={{
                    background: '#eef2ff',
                    border: '1px solid #c7d2fe',
                    borderRadius: '10px',
                    padding: '10px 14px',
                    marginBottom: '14px',
                    fontSize: '0.84rem',
                    color: '#312e81',
                  }}
                >
                  Se reprogramarán <strong>{previewMoves.length}</strong>{' '}
                  {previewMoves.length === 1 ? 'requisición pendiente' : 'requisiciones pendientes'} respetando prioridad,
                  capacidad diaria ({scheduleCfg.dailyCapacity.toLocaleString('es-CO')} uds/día) y días hábiles.
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '340px', overflowY: 'auto', marginBottom: '16px' }}>
                  {previewMoves.map((m) => (
                    <div
                      key={m.req.id}
                      style={{
                        border: '1px solid #e2e8f0',
                        borderRadius: '9px',
                        padding: '10px 12px',
                        background: '#ffffff',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '10px',
                        flexWrap: 'wrap',
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 700, color: '#0f172a', fontSize: '0.88rem' }}>
                          {m.req.marquilla}{' '}
                          <span style={{ fontWeight: 600, color: '#475569', fontSize: '0.78rem' }}>
                            ({m.remainingUnits.toLocaleString('es-CO')} uds)
                          </span>
                          {m.req.prioridad === 'Prioridad' && (
                            <span className="mq-badge badge-prioridad" style={{ marginLeft: '6px' }}>
                              ⚡ Prioridad
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: '0.76rem', color: '#475569', marginTop: '2px' }}>{m.reason}</div>
                      </div>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem', fontWeight: 700 }}>
                        <span style={{ color: '#64748b', textDecoration: 'line-through' }}>{formatDateCO(m.fromDate)}</span>
                        <i className="fa-solid fa-arrow-right" style={{ color: '#4f46e5', fontSize: '0.75rem' }}></i>
                        <span style={{ color: '#0f766e', background: '#f0fdfa', padding: '3px 8px', borderRadius: '6px', border: '1px solid #99f6e4' }}>
                          {formatDateCO(m.toDate)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                  <button type="button" className="mq-btn" onClick={() => setPreviewMoves(null)} disabled={applyingBatch}>
                    Cancelar
                  </button>
                  <button
                    type="button"
                    className="mq-btn mq-btn-indigo"
                    onClick={handleApplyBatchMoves}
                    disabled={applyingBatch}
                  >
                    <i className="fa-solid fa-check"></i>{' '}
                    {applyingBatch ? 'Aplicando...' : `Confirmar ${previewMoves.length} Reprogramaciones`}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

