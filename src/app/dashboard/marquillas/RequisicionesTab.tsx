"use client";
import React, { useState, useMemo, useEffect } from 'react';
import { addDoc, collection, deleteDoc, doc, serverTimestamp, updateDoc, writeBatch } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import PaginationBar from './PaginationBar';
import SearchableReferenciaSelect from './SearchableReferenciaSelect';
import {
  DestinoEntrega,
  DraftAprobacion,
  MarquillaAprobacion,
  MarquillaArea,
  MarquillaPresentacion,
  MarquillaPrioridad,
  MarquillaProduccion,
  MarquillaReferencia,
  MarquillaRequisicion,
  RequisicionEstado,
} from './types';
import {
  cleanNoteText,
  findMatchingAprobacion,
  findMatchingReferencia,
  formatDateCO,
  getLocalTodayStr,
  isAprobacionAprobada,
  normalizeForSearch,
  normalizeMedida,
} from './utils';
import {
  computeCascadeAfterNewRequisition,
  computePushDayPendingForward,
  getEffectiveReqDate,
  loadScheduleConfig,
} from './smartSchedule';

interface Props {
  requisiciones: MarquillaRequisicion[];
  produccion: MarquillaProduccion[];
  referencias: MarquillaReferencia[];
  aprobaciones: MarquillaAprobacion[];
  userName: string;
  draftSearch?: string | null;
  draftFechaProgramada?: string | null;
  onClearCalendarDraft?: () => void;
  onRequestAprobacion: (draft: DraftAprobacion) => void;
}

export default function RequisicionesTab({
  requisiciones,
  produccion,
  referencias,
  aprobaciones,
  userName,
  draftSearch,
  draftFechaProgramada,
  onClearCalendarDraft,
  onRequestAprobacion,
}: Props) {
  const [showForm, setShowForm] = useState(false);
  const [showMoreFields, setShowMoreFields] = useState(false);
  const [saving, setSaving] = useState(false);

  // Filters & pagination
  const [search, setSearch] = useState('');
  const [areaFilter, setAreaFilter] = useState<'Todas' | MarquillaArea>('Todas');
  const [estadoFilter, setEstadoFilter] = useState<'Todos' | RequisicionEstado>('Todos');
  const [onlyPriority, setOnlyPriority] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);

  useEffect(() => {
    setPage(1);
  }, [search, areaFilter, estadoFilter, onlyPriority]);

  // New requisition form state
  const [area, setArea] = useState<MarquillaArea>('Toalla');
  const [fechaSolicitud, setFechaSolicitud] = useState(getLocalTodayStr());
  const [pedido, setPedido] = useState('LINEA');
  const [marquilla, setMarquilla] = useState('');
  const [medida, setMedida] = useState('');
  const [lote, setLote] = useState('');
  const [fechaProgramada, setFechaProgramada] = useState(getLocalTodayStr());
  const [presentacion, setPresentacion] = useState<MarquillaPresentacion>('Cortadas');
  const [prioridad, setPrioridad] = useState<MarquillaPrioridad>('Normal');
  const [cantidadSolicitada, setCantidadSolicitada] = useState('');
  const [observacion, setObservacion] = useState('');
  const [esMarquillaNuevaChoice, setEsMarquillaNuevaChoice] = useState<'pendiente' | 'nueva' | 'existente'>('pendiente');
  const [autoRescheduleSameDay, setAutoRescheduleSameDay] = useState(true);
  const [forceBumpNormalToday, setForceBumpNormalToday] = useState(false);
  const [rescheduleToast, setRescheduleToast] = useState<string[] | null>(null);

  // Handle cross-tab navigation from Calendario
  useEffect(() => {
    if (draftSearch) {
      setSearch(draftSearch);
      setAreaFilter('Todas');
      setEstadoFilter('Todos');
      setOnlyPriority(false);
      onClearCalendarDraft?.();
    } else if (draftFechaProgramada) {
      setFechaProgramada(draftFechaProgramada);
      setShowForm(true);
      onClearCalendarDraft?.();
    }
  }, [draftSearch, draftFechaProgramada, onClearCalendarDraft]);

  // Produce / Abonar modal
  const [producingItem, setProducingItem] = useState<MarquillaRequisicion | null>(null);
  const [prodMode, setProdMode] = useState<'abonar' | 'completar'>('completar');
  const [prodCantidad, setProdCantidad] = useState('');
  const [prodFecha, setProdFecha] = useState(getLocalTodayStr());
  const [prodDestinoEntrega, setProdDestinoEntrega] = useState<DestinoEntrega>('Pendiente');
  const [prodObs, setProdObs] = useState('');
  const [savingProd, setSavingProd] = useState(false);

  // Abono history modal
  const [historyItem, setHistoryItem] = useState<MarquillaRequisicion | null>(null);

  const abonosByReqId = useMemo(() => {
    const map = new Map<string, MarquillaProduccion[]>();
    produccion.forEach((p) => {
      if (!p.requisicionId) return;
      if (!map.has(p.requisicionId)) map.set(p.requisicionId, []);
      map.get(p.requisicionId)!.push(p);
    });
    map.forEach((list) => {
      list.sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''));
    });
    return map;
  }, [produccion]);

  const filtered = useMemo(() => {
    const q = normalizeForSearch(search);
    const matches = requisiciones.filter((r) => {
      if (areaFilter !== 'Todas' && r.area !== areaFilter) return false;
      if (estadoFilter !== 'Todos' && r.estado !== estadoFilter) return false;
      if (onlyPriority && r.prioridad !== 'Prioridad') return false;
      if (!q) return true;
      return (
        normalizeForSearch(r.marquilla).includes(q) ||
        normalizeForSearch(r.pedido).includes(q) ||
        normalizeForSearch(r.medida).includes(q) ||
        normalizeForSearch(r.lote).includes(q) ||
        normalizeForSearch(r.observacion).includes(q)
      );
    });

    const isOpenPriority = (r: MarquillaRequisicion) =>
      r.prioridad === 'Prioridad' && r.estado !== 'Cumplido' && r.estado !== 'Cancelado';

    return [...matches].sort((a, b) => {
      const aPrio = isOpenPriority(a) ? 0 : 1;
      const bPrio = isOpenPriority(b) ? 0 : 1;
      return aPrio - bPrio;
    });
  }, [requisiciones, search, areaFilter, estadoFilter, onlyPriority]);

  const hasActiveFilters =
    search.trim() !== '' || areaFilter !== 'Todas' || estadoFilter !== 'Todos' || onlyPriority;

  const handleClearFilters = () => {
    setSearch('');
    setAreaFilter('Todas');
    setEstadoFilter('Todos');
    setOnlyPriority(false);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const cant = Number(cantidadSolicitada);
    if (!marquilla.trim() || !cant || cant <= 0) {
      alert('Ingresa el nombre de la marquilla y una cantidad solicitada mayor a 0.');
      return;
    }

    const cleanMarquilla = marquilla.trim().toUpperCase();
    const refExistsOnSubmit = findMatchingReferencia(referencias, cleanMarquilla, medida);
    const aprobExistsOnSubmit = !refExistsOnSubmit
      ? findMatchingAprobacion(aprobaciones, cleanMarquilla, medida)
      : null;

    if (!refExistsOnSubmit && !aprobExistsOnSubmit && esMarquillaNuevaChoice === 'pendiente') {
      alert('Indica primero si esta marquilla es nueva o si ya existía para agregarla al catálogo.');
      return;
    }

    setSaving(true);
    try {
      const targetFechaProg = fechaProgramada || fechaSolicitud || getLocalTodayStr();

      // Si el usuario indicó que ya existía (solo faltaba en el catálogo), la registramos automáticamente
      if (!refExistsOnSubmit && !aprobExistsOnSubmit && esMarquillaNuevaChoice === 'existente') {
        await addDoc(collection(db, 'marquillas_referencias'), {
          referencia: cleanMarquilla,
          area,
          medida: normalizeMedida(medida),
          presentacion,
          codigoSiesa: '',
          composicion: '',
          observacion: 'Referencia existente agregada desde Requisición',
          creadoPor: userName,
          createdAt: serverTimestamp(),
        });
      }

      // Calcular reprogramación inteligente de pendientes existentes si este pedido se agenda con conflicto
      const cfg = loadScheduleConfig();
      const existingOpenForCalendar = requisiciones.filter(
        (r) => r.enCalendario && r.estado !== 'Cumplido' && r.estado !== 'Cancelado'
      );

      let cascadeMoves = autoRescheduleSameDay
        ? computeCascadeAfterNewRequisition(
            existingOpenForCalendar,
            {
              fechaProgramada: targetFechaProg,
              cantidadSolicitada: cant,
              prioridad,
              marquilla: cleanMarquilla,
            },
            cfg
          )
        : [];

      // Si el usuario marcó explícitamente que este pedido del mismo día le ocupa el turno, mover los pendientes normales de ese día
      if (forceBumpNormalToday && cascadeMoves.length === 0) {
        const normalSameDay = existingOpenForCalendar.filter(
          (r) => getEffectiveReqDate(r) === targetFechaProg && r.prioridad === 'Normal'
        );
        if (normalSameDay.length > 0) {
          const allOtherNormalAndFuture = existingOpenForCalendar.filter(
            (r) => getEffectiveReqDate(r) > targetFechaProg || (getEffectiveReqDate(r) === targetFechaProg && r.prioridad === 'Normal')
          );
          cascadeMoves = computePushDayPendingForward(
            allOtherNormalAndFuture,
            targetFechaProg,
            cfg,
            `Desplazada automáticamente por pedido urgente del mismo día (${cleanMarquilla})`
          );
        }
      }

      await addDoc(collection(db, 'marquillas_requisiciones'), {
        area,
        fechaSolicitud: fechaSolicitud || getLocalTodayStr(),
        pedido: pedido.trim() || 'LINEA',
        marquilla: cleanMarquilla,
        medida: normalizeMedida(medida),
        lote: lote.trim(),
        fechaProgramada: targetFechaProg,
        presentacion,
        prioridad,
        cantidadSolicitada: cant,
        cantidadRealizada: 0,
        observacion: cleanNoteText(observacion),
        estado: 'Pendiente',
        enCalendario: true,
        creadoPor: userName,
        createdAt: serverTimestamp(),
      });

      if (cascadeMoves.length > 0) {
        const batch = writeBatch(db);
        for (const m of cascadeMoves) {
          batch.update(doc(db, 'marquillas_requisiciones', m.req.id), {
            fechaProgramada: m.toDate,
            fechaProgramadaOriginal: m.req.fechaProgramadaOriginal || m.fromDate,
            reprogramadoMotivo: m.reason,
          });
        }
        await batch.commit();
        const summaryLines = cascadeMoves
          .slice(0, 5)
          .map((m) => `${m.req.marquilla}: ${formatDateCO(m.fromDate)} → ${formatDateCO(m.toDate)}`);
        if (cascadeMoves.length > 5) {
          summaryLines.push(`...y ${cascadeMoves.length - 5} más.`);
        }
        setRescheduleToast(summaryLines);
        setTimeout(() => setRescheduleToast(null), 6500);
      }

      setMarquilla('');
      setMedida('');
      setLote('');
      setCantidadSolicitada('');
      setObservacion('');
      setEsMarquillaNuevaChoice('pendiente');
      setPrioridad('Normal');
      setForceBumpNormalToday(false);
      setShowForm(false);
    } catch (err: any) {
      alert('Error creando requisición: ' + (err.message || 'Error'));
    } finally {
      setSaving(false);
    }
  };

  const openProduceModal = (item: MarquillaRequisicion, mode: 'abonar' | 'completar' = 'completar') => {
    const faltante = Math.max(0, (item.cantidadSolicitada || 0) - (item.cantidadRealizada || 0));
    setProducingItem(item);
    setProdMode(mode);
    setProdCantidad(mode === 'abonar' ? '' : String(faltante > 0 ? faltante : item.cantidadSolicitada || ''));
    setProdFecha(getLocalTodayStr());
    setProdDestinoEntrega('Pendiente');
    setProdObs('');
  };

  const handleConfirmProduction = async () => {
    if (!producingItem) return;
    const qty = Number(prodCantidad);
    if (!qty || qty <= 0) {
      alert('Ingresa una cantidad producida real mayor a 0.');
      return;
    }

    setSavingProd(true);
    try {
      const nuevaRealizada = (producingItem.cantidadRealizada || 0) + qty;
      const nuevoEstado: RequisicionEstado =
        nuevaRealizada >= producingItem.cantidadSolicitada ? 'Cumplido' : 'Parcial';

      // 1. Update requisition
      await updateDoc(doc(db, 'marquillas_requisiciones', producingItem.id), {
        cantidadRealizada: nuevaRealizada,
        estado: nuevoEstado,
      });

      // 2. Automatically log into Producción Diaria (no double entry!)
      const clickDay = getLocalTodayStr();
      const isAlmacen = prodDestinoEntrega === 'Almacén';
      const isDeliveredNow = prodDestinoEntrega !== 'Pendiente';
      await addDoc(collection(db, 'marquillas_produccion'), {
        fecha: prodFecha || clickDay,
        area: producingItem.area,
        pedido: producingItem.pedido || 'LINEA',
        marquilla: producingItem.marquilla,
        medida: normalizeMedida(producingItem.medida),
        lote: producingItem.lote || '',
        cantidadSolicitada: producingItem.cantidadSolicitada || 0,
        cantidad: qty,
        presentacion: producingItem.presentacion || 'Cortadas',
        prioridad: producingItem.prioridad || 'Normal',
        requisicionId: producingItem.id,
        destinoEntrega: prodDestinoEntrega,
        fechaEntrega: isDeliveredNow ? clickDay : '',
        entregadoAlmacen: isAlmacen,
        fechaEntregaAlmacen: isAlmacen ? clickDay : '',
        observacion: cleanNoteText(prodObs || producingItem.observacion),
        enCalendario: true,
        registradoPor: userName,
        createdAt: serverTimestamp(),
      });

      setProducingItem(null);
    } catch (err: any) {
      alert('Error registrando producción: ' + (err.message || 'Error'));
    } finally {
      setSavingProd(false);
    }
  };

  const handleCancelReq = async (item: MarquillaRequisicion) => {
    const motivo = prompt(`Motivo de cancelación para "${item.marquilla}" (opcional):`, 'Cancelado por el área solicitante');
    if (motivo === null) return;
    try {
      await updateDoc(doc(db, 'marquillas_requisiciones', item.id), {
        estado: 'Cancelado',
        motivoCancelacion: motivo.trim() || 'Cancelado',
      });
    } catch (err: any) {
      alert('Error al cancelar: ' + (err.message || 'Error'));
    }
  };

  const handleDeleteReq = async (item: MarquillaRequisicion) => {
    if (!confirm(`¿Eliminar definitivamente la requisición de "${item.marquilla}"?`)) return;
    try {
      await deleteDoc(doc(db, 'marquillas_requisiciones', item.id));
    } catch (err: any) {
      alert('Error al eliminar: ' + (err.message || 'Error'));
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'Fecha Solicitud', 'Área', 'Pedido', 'Marquilla', 'Medida', 'Lote',
      'Fecha Programada', 'Presentación', 'Prioridad', 'Solicitada', 'Realizada',
      'Faltantes', 'Estado', 'Observación',
    ];
    const rows = filtered.map((r) => {
      const falt = Math.max(0, (r.cantidadSolicitada || 0) - (r.cantidadRealizada || 0));
      return [
        formatDateCO(r.fechaSolicitud), r.area, r.pedido, r.marquilla, normalizeMedida(r.medida), r.lote,
        formatDateCO(r.fechaProgramada), r.presentacion, r.prioridad, r.cantidadSolicitada,
        r.cantidadRealizada, r.estado === 'Cancelado' ? 0 : falt, r.estado,
        r.motivoCancelacion ? `${cleanNoteText(r.observacion)} [Cancelado: ${r.motivoCancelacion}]` : cleanNoteText(r.observacion),
      ]
        .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
        .join(',');
    });
    const csv = '\uFEFF' + [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `requisiciones_marquillas_${getLocalTodayStr()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const getAreaBadgeClass = (a: MarquillaArea) =>
    a === 'Toalla' ? 'badge-toalla' : a === 'Hamaca' ? 'badge-hamaca' : 'badge-maquila';

  const getEstadoBadgeClass = (e: RequisicionEstado) =>
    e === 'Cumplido'
      ? 'badge-cumplido'
      : e === 'Parcial'
        ? 'badge-parcial'
        : e === 'Cancelado'
          ? 'badge-cancelado'
          : 'badge-pendiente';

  const totalSolicitadoFiltered = filtered.reduce((acc, r) => acc + (r.estado === 'Cancelado' ? 0 : Number(r.cantidadSolicitada) || 0), 0);
  const totalRealizadoFiltered = filtered.reduce((acc, r) => acc + (Number(r.cantidadRealizada) || 0), 0);
  const totalFaltanteFiltered = filtered.reduce(
    (acc, r) => acc + (r.estado === 'Cancelado' ? 0 : Math.max(0, (Number(r.cantidadSolicitada) || 0) - (Number(r.cantidadRealizada) || 0))),
    0
  );

  const paginated = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page, pageSize]);

  return (
    <div className="mq-card">
      {rescheduleToast && (
        <div
          style={{
            position: 'fixed',
            bottom: '24px',
            right: '24px',
            zIndex: 3500,
            maxWidth: '420px',
            background: '#eef2ff',
            border: '1px solid #a5b4fc',
            color: '#1e1b4b',
            borderRadius: '12px',
            padding: '13px 16px',
            boxShadow: '0 14px 32px rgba(15, 23, 42, 0.18)',
            fontSize: '0.84rem',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', marginBottom: '6px' }}>
            <strong style={{ color: '#312e81' }}>
              <i className="fa-solid fa-wand-magic-sparkles" style={{ marginRight: '6px', color: '#4f46e5' }}></i>
              Calendario reprogramado automáticamente
            </strong>
            <button
              type="button"
              onClick={() => setRescheduleToast(null)}
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#4338ca' }}
            >
              <i className="fa-solid fa-xmark"></i>
            </button>
          </div>
          <ul style={{ margin: 0, paddingLeft: '18px', lineHeight: 1.45 }}>
            {rescheduleToast.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="mq-card-header">
        <h3>
          <i className="fa-solid fa-clipboard-list" style={{ color: '#209D88' }}></i>
          Requisiciones de Marquillas (Toalla, Hamaca y Otras Áreas)
        </h3>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button type="button" className="mq-btn" onClick={handleExportCsv}>
            <i className="fa-solid fa-file-excel" style={{ color: '#059669' }}></i> Exportar CSV
          </button>
          <button
            type="button"
            className="mq-btn mq-btn-primary"
            onClick={() => {
              setFechaProgramada(getLocalTodayStr());
              setShowMoreFields(false);
              setShowForm(true);
            }}
          >
            <i className="fa-solid fa-plus"></i>
            Nueva Requisición
          </button>
        </div>
      </div>

      {showForm && (
        <div className="mq-modal-overlay" onClick={() => !saving && setShowForm(false)}>
          <div className="mq-modal-content" style={{ maxWidth: '580px' }} onClick={(e) => e.stopPropagation()}>
            <div className="mq-modal-header">
              <h3>
                <i className="fa-solid fa-clipboard-list" style={{ color: '#0f766e', marginRight: '8px' }}></i>
                Nueva Requisición de Marquilla
              </h3>
              <button
                type="button"
                className="mq-btn mq-btn-sm"
                onClick={() => setShowForm(false)}
                disabled={saving}
              >
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>
            <form onSubmit={handleCreate}>
              {/* Campos esenciales (solo lo indispensable para registrar rápido) */}
              <div className="mq-field" style={{ marginBottom: '12px' }}>
                <label>Marquilla / Referencia *</label>
                <SearchableReferenciaSelect
                  value={marquilla}
                  referencias={referencias}
                  onChangeText={(txt) => {
                    setMarquilla(txt);
                    setEsMarquillaNuevaChoice('pendiente');
                  }}
                  onSelectReferencia={(found) => {
                    setMarquilla(found.referencia);
                    setEsMarquillaNuevaChoice('pendiente');
                    if (found.medida) setMedida(normalizeMedida(found.medida));
                    if (found.presentacion) setPresentacion(found.presentacion);
                    setArea(found.area);
                  }}
                  placeholder="Buscar referencia (Ej: TELARY, BRH30-28...)"
                />
              </div>

              <div className="mq-form-grid" style={{ gridTemplateColumns: '1fr 1fr', marginBottom: '12px' }}>
                <div className="mq-field">
                  <label>Cantidad Solicitada *</label>
                  <input
                    type="number"
                    min="1"
                    value={cantidadSolicitada}
                    onChange={(e) => setCantidadSolicitada(e.target.value)}
                    placeholder="Ej: 3000"
                    required
                  />
                </div>
                <div className="mq-field">
                  <label>Prioridad</label>
                  <select value={prioridad} onChange={(e) => setPrioridad(e.target.value as MarquillaPrioridad)}>
                    <option value="Normal">Normal</option>
                    <option value="Prioridad">Prioridad (Urgente)</option>
                  </select>
                </div>
                <div className="mq-field" style={{ gridColumn: '1 / -1' }}>
                  <label>Área / Línea *</label>
                  <select value={area} onChange={(e) => setArea(e.target.value as MarquillaArea)}>
                    <option value="Toalla">Toalla</option>
                    <option value="Hamaca">Hamaca</option>
                    <option value="Maquila / Otras">Maquila / Otras Áreas</option>
                  </select>
                </div>
              </div>

              {/* Botón desplegable para campos opcionales */}
              <div style={{ marginBottom: '12px' }}>
                <button
                  type="button"
                  onClick={() => setShowMoreFields((v) => !v)}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '8px',
                    padding: '8px 12px',
                    borderRadius: '8px',
                    border: '1px dashed #cbd5e1',
                    background: '#f8fafc',
                    color: '#334155',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  <span>
                    <i className={`fa-solid ${showMoreFields ? 'fa-chevron-up' : 'fa-sliders'}`} style={{ marginRight: '7px', color: '#0f766e' }}></i>
                    {showMoreFields ? 'Ocultar detalles opcionales' : 'Más detalles (Medida, Lote, Pedido, Presentación, Notas)'}
                  </span>
                  <span style={{ fontSize: '0.74rem', color: '#64748b' }}>
                    {[medida && normalizeMedida(medida), presentacion, pedido && pedido !== 'LINEA' ? `Ped: ${pedido}` : 'LINEA', lote && `Lote ${lote}`]
                      .filter(Boolean)
                      .join(' • ')}
                  </span>
                </button>

                {showMoreFields && (
                  <div
                    style={{
                      marginTop: '10px',
                      padding: '12px',
                      background: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      borderRadius: '10px',
                    }}
                  >
                    <div className="mq-form-grid" style={{ gridTemplateColumns: '1fr 1fr', marginBottom: '10px' }}>
                      <div className="mq-field">
                        <label>Medida</label>
                        <input
                          type="text"
                          value={medida}
                          onChange={(e) => setMedida(e.target.value)}
                          onBlur={() => setMedida((v) => normalizeMedida(v))}
                          placeholder="Ej: 70x140, UNICA"
                        />
                      </div>
                      <div className="mq-field">
                        <label>Presentación</label>
                        <select
                          value={presentacion}
                          onChange={(e) => setPresentacion(e.target.value as MarquillaPresentacion)}
                        >
                          <option value="Cortadas">Cortadas</option>
                          <option value="Rollo">Rollo</option>
                          <option value="Mixto">Mixto (Rollo y Cortadas)</option>
                        </select>
                      </div>
                      <div className="mq-field">
                        <label>Pedido / Cliente</label>
                        <input
                          type="text"
                          value={pedido}
                          onChange={(e) => setPedido(e.target.value)}
                          placeholder="LINEA, 3493..."
                        />
                      </div>
                      <div className="mq-field">
                        <label>Lote (Opcional)</label>
                        <input
                          type="text"
                          value={lote}
                          onChange={(e) => setLote(e.target.value)}
                          placeholder="Ej: 046233826"
                        />
                      </div>
                      <div className="mq-field" style={{ gridColumn: '1 / -1' }}>
                        <label>Fecha de Solicitud</label>
                        <input type="date" value={fechaSolicitud} onChange={(e) => setFechaSolicitud(e.target.value)} />
                      </div>
                    </div>
                    <div className="mq-field">
                      <label>Observaciones</label>
                      <input
                        type="text"
                        value={observacion}
                        onChange={(e) => setObservacion(e.target.value)}
                        placeholder="Ej: SIN CÓDIGO DE BARRAS, NUEVA..."
                      />
                    </div>
                  </div>
                )}
              </div>

          {/* Paso 2 del flujo: ¿Marquilla existe? */}
          {marquilla.trim().length >= 2 && (() => {
            const refExists = findMatchingReferencia(referencias, marquilla, medida);
            const aprobMatch = findMatchingAprobacion(aprobaciones, marquilla, medida);
            if (refExists) {
              return (
                <div
                  style={{
                    background: '#ecfdf5',
                    border: '1px solid #a7f3d0',
                    color: '#065f46',
                    borderRadius: '8px',
                    padding: '8px 12px',
                    marginBottom: '12px',
                    fontSize: '0.82rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    flexWrap: 'wrap',
                  }}
                >
                  <i className="fa-solid fa-circle-check"></i>
                  <span>
                    Marquilla existente en catálogo ({refExists.referencia}
                    {refExists.medida ? ` ${normalizeMedida(refExists.medida)}` : ''})
                    {refExists.codigoSiesa ? ` • Código SIESA: ${refExists.codigoSiesa}` : ' • Sin código SIESA aún'}
                  </span>
                </div>
              );
            }
            const isApproved = isAprobacionAprobada(aprobMatch);
            if (aprobMatch) {
              return (
                <div
                  style={{
                    background: isApproved ? '#ecfdf5' : '#fffbeb',
                    border: `1px solid ${isApproved ? '#a7f3d0' : '#fcd34d'}`,
                    color: isApproved ? '#065f46' : '#92400e',
                    borderRadius: '8px',
                    padding: '9px 12px',
                    marginBottom: '12px',
                    fontSize: '0.82rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                  }}
                >
                  <i className={`fa-solid ${isApproved ? 'fa-stamp' : 'fa-triangle-exclamation'}`}></i>
                  <span>
                    {isApproved
                      ? `Marquilla nueva aprobada por Ventas (${aprobMatch.consecutivo}). Lista para imprimir.`
                      : `Marquilla nueva con aprobación ${aprobMatch.consecutivo} pendiente por Ventas.`}
                  </span>
                </div>
              );
            }
            return (
              <div
                style={{
                  background: esMarquillaNuevaChoice === 'existente' ? '#f0fdfa' : '#fffbeb',
                  border: `1px solid ${esMarquillaNuevaChoice === 'existente' ? '#99f6e4' : '#fcd34d'}`,
                  color: esMarquillaNuevaChoice === 'existente' ? '#0f766e' : '#92400e',
                  borderRadius: '10px',
                  padding: '11px 13px',
                  marginBottom: '12px',
                  fontSize: '0.82rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '9px',
                }}
              >
                <div style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: '7px' }}>
                  <i className={`fa-solid ${esMarquillaNuevaChoice === 'existente' ? 'fa-book-bookmark' : 'fa-circle-question'}`}></i>
                  <span>Esta referencia no está en el catálogo. ¿Es una marquilla nueva?</span>
                </div>

                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className={`mq-btn mq-btn-sm ${esMarquillaNuevaChoice === 'nueva' ? 'mq-btn-primary' : ''}`}
                    style={
                      esMarquillaNuevaChoice === 'nueva'
                        ? { background: '#d97706', borderColor: '#b45309', color: '#ffffff' }
                        : undefined
                    }
                    onClick={() => setEsMarquillaNuevaChoice('nueva')}
                  >
                    <i className="fa-solid fa-sparkles"></i> Sí, es nueva (requiere aprobación)
                  </button>
                  <button
                    type="button"
                    className={`mq-btn mq-btn-sm ${esMarquillaNuevaChoice === 'existente' ? 'mq-btn-teal' : ''}`}
                    onClick={() => setEsMarquillaNuevaChoice('existente')}
                  >
                    <i className="fa-solid fa-check-double"></i> No, ya existía (agregar al catálogo)
                  </button>
                </div>

                {esMarquillaNuevaChoice === 'nueva' && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '10px',
                      flexWrap: 'wrap',
                      paddingTop: '4px',
                      borderTop: '1px dashed #fcd34d',
                    }}
                  >
                    <span>Requiere Diseño y Formato de Aprobación por Ventas antes de imprimir.</span>
                    <button
                      type="button"
                      className="mq-btn mq-btn-sm mq-btn-teal"
                      onClick={() =>
                        onRequestAprobacion({
                          marquillaReferencia: medida.trim()
                            ? `${marquilla.trim().toUpperCase()} ${normalizeMedida(medida)}`
                            : marquilla.trim().toUpperCase(),
                          pedido: pedido.trim(),
                          area,
                          medida: normalizeMedida(medida),
                          presentacion,
                        })
                      }
                    >
                      <i className="fa-solid fa-stamp"></i> Ir a Aprobación
                    </button>
                  </div>
                )}

                {esMarquillaNuevaChoice === 'existente' && (
                  <div style={{ fontSize: '0.8rem', color: '#0f766e' }}>
                    <i className="fa-solid fa-circle-check" style={{ marginRight: '6px' }}></i>
                    Al guardar la requisición, <strong>{marquilla.trim().toUpperCase()}</strong> se agregará automáticamente al catálogo de Referencias sin pedir aprobación de Ventas.
                  </div>
                )}
              </div>
            );
          })()}

          {/* Aviso inteligente si ya hay programación pendiente en la fecha programada */}
          {(() => {
            const targetDate = fechaProgramada || fechaSolicitud || getLocalTodayStr();
            const openCalReqs = requisiciones.filter(
              (r) => r.enCalendario && r.estado !== 'Cumplido' && r.estado !== 'Cancelado'
            );
            const sameDayOpen = openCalReqs.filter((r) => getEffectiveReqDate(r) === targetDate);
            if (sameDayOpen.length === 0) return null;

            const cfg = loadScheduleConfig();
            const qtyNum = Number(cantidadSolicitada) || 0;
            const autoMoves = computeCascadeAfterNewRequisition(
              openCalReqs,
              {
                fechaProgramada: targetDate,
                cantidadSolicitada: qtyNum,
                prioridad,
                marquilla: marquilla.trim().toUpperCase() || 'NUEVO PEDIDO',
              },
              cfg
            );
            const normalSameDayCount = sameDayOpen.filter((r) => r.prioridad === 'Normal').length;

            return (
              <div
                style={{
                  background: '#eef2ff',
                  border: '1px solid #c7d2fe',
                  borderRadius: '10px',
                  padding: '10px 14px',
                  marginBottom: '12px',
                  fontSize: '0.82rem',
                  color: '#312e81',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                }}
              >
                <div style={{ fontWeight: 700 }}>
                  <i className="fa-solid fa-wand-magic-sparkles" style={{ marginRight: '6px', color: '#4f46e5' }}></i>
                  Programación del {formatDateCO(targetDate)}: ya hay {sameDayOpen.length}{' '}
                  {sameDayOpen.length === 1 ? 'requisición pendiente' : 'requisiciones pendientes'} ese día.
                </div>

                {autoMoves.length > 0 ? (
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={autoRescheduleSameDay}
                      onChange={(e) => setAutoRescheduleSameDay(e.target.checked)}
                    />
                    <span>
                      Reprogramar automáticamente <strong>{autoMoves.length}</strong>{' '}
                      {autoMoves.length === 1 ? 'pendiente desplazada' : 'pendientes desplazadas'} al siguiente día hábil
                      ({autoMoves.slice(0, 2).map((m) => `${m.req.marquilla} → ${formatDateCO(m.toDate)}`).join(', ')}
                      {autoMoves.length > 2 ? ` +${autoMoves.length - 2}` : ''})
                    </span>
                  </label>
                ) : normalSameDayCount > 0 ? (
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={forceBumpNormalToday}
                      onChange={(e) => setForceBumpNormalToday(e.target.checked)}
                    />
                    <span>
                      Este pedido para el mismo día desordena mi turno: mover las{' '}
                      <strong>{normalSameDayCount}</strong> pendientes normales del {formatDateCO(targetDate)} al siguiente día hábil
                    </span>
                  </label>
                ) : null}
              </div>
            );
          })()}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', paddingTop: '12px', borderTop: '1px solid #e2e8f0' }}>
            <button type="button" className="mq-btn" onClick={() => setShowForm(false)} disabled={saving}>
              Cancelar
            </button>
            <button type="submit" className="mq-btn mq-btn-success" disabled={saving}>
              <i className="fa-solid fa-floppy-disk"></i> {saving ? 'Guardando...' : 'Guardar Requisición'}
            </button>
          </div>
            </form>
          </div>
        </div>
      )}

      {/* Filters Toolbar */}
      <div className="mq-toolbar">
        <div className="mq-search">
          <i className="fa-solid fa-magnifying-glass"></i>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por marquilla, pedido, medida, lote u observación..."
          />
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
          {(['Todos', 'Pendiente', 'Parcial', 'Cumplido', 'Cancelado'] as const).map((st) => (
            <button
              key={st}
              type="button"
              className={`mq-pill ${estadoFilter === st ? 'active' : ''}`}
              onClick={() => setEstadoFilter(st)}
            >
              {st}
            </button>
          ))}
          <button
            type="button"
            className={`mq-pill ${onlyPriority ? 'active' : ''}`}
            onClick={() => setOnlyPriority((v) => !v)}
          >
            <i className="fa-solid fa-bolt" style={{ color: onlyPriority ? '#fde047' : '#ef4444' }}></i> Prioridad
          </button>
        </div>
      </div>

      {/* Summary Bar */}
      <div
        style={{
          display: 'flex',
          gap: '18px',
          flexWrap: 'wrap',
          padding: '10px 14px',
          background: '#f8fafc',
          borderRadius: '10px',
          marginBottom: '14px',
          fontSize: '0.84rem',
          color: '#334155',
        }}
      >
        <span>
          Mostrando <strong>{filtered.length}</strong> requisiciones
        </span>
        <span>
          Solicitadas: <strong>{totalSolicitadoFiltered.toLocaleString('es-CO')}</strong>
        </span>
        <span>
          Realizadas: <strong style={{ color: '#059669' }}>{totalRealizadoFiltered.toLocaleString('es-CO')}</strong>
        </span>
        <span>
          Faltantes: <strong style={{ color: totalFaltanteFiltered > 0 ? '#d97706' : '#059669' }}>{totalFaltanteFiltered.toLocaleString('es-CO')}</strong>
        </span>
      </div>

      <div className="mq-table-wrap">
        <table className="mq-table">
          <thead>
            <tr>
              <th>Fecha / Área</th>
              <th>Pedido</th>
              <th>Marquilla / Detalle</th>
              <th>Presentación</th>
              <th style={{ textAlign: 'right' }}>Solicitada</th>
              <th style={{ textAlign: 'right' }}>Realizada</th>
              <th style={{ textAlign: 'right' }}>Faltante</th>
              <th>Estado</th>
              <th style={{ textAlign: 'center' }}>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {paginated.length > 0 ? (
              paginated.map((item) => {
                const faltante =
                  item.estado === 'Cancelado'
                    ? 0
                    : Math.max(0, (item.cantidadSolicitada || 0) - (item.cantidadRealizada || 0));
                const isOpenReq = item.estado !== 'Cumplido' && item.estado !== 'Cancelado';
                const refMatch = isOpenReq ? findMatchingReferencia(referencias, item.marquilla, item.medida) : null;
                const aprobMatch =
                  isOpenReq && !refMatch ? findMatchingAprobacion(aprobaciones, item.marquilla, item.medida) : null;
                const isApproved = isAprobacionAprobada(aprobMatch);
                const needsAprobacion = isOpenReq && !refMatch && !isApproved;
                return (
                  <tr key={item.id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{formatDateCO(item.fechaSolicitud)}</div>
                      <span className={`mq-badge ${getAreaBadgeClass(item.area)}`} style={{ marginTop: '4px' }}>
                        {item.area}
                      </span>
                    </td>
                    <td>
                      <strong>{item.pedido || 'LINEA'}</strong>
                      {item.lote && (
                        <div style={{ fontSize: '0.76rem', color: '#475569' }}>Lote: {item.lote}</div>
                      )}
                    </td>
                    <td>
                      <div style={{ fontWeight: 700, color: '#0f172a', display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '5px' }}>
                        <span>{item.marquilla}</span>
                        {item.prioridad === 'Prioridad' && (
                          <span className="mq-badge badge-prioridad">
                            <i className="fa-solid fa-bolt"></i> Prioridad
                          </span>
                        )}
                        {isOpenReq && !refMatch && (
                          isApproved && aprobMatch ? (
                            <span className="mq-badge badge-cumplido" title={`Aprobada por ${aprobMatch.nombre}`}>
                              <i className="fa-solid fa-stamp"></i> Aprobada ({aprobMatch.consecutivo})
                            </span>
                          ) : aprobMatch?.estadoAprobacion === 'Rechazada' ? (
                            <span className="mq-badge badge-prioridad" title={aprobMatch.motivoRechazo || 'Corrección solicitada por Ventas'}>
                              <i className="fa-solid fa-rotate-left"></i> Corrección ({aprobMatch.consecutivo})
                            </span>
                          ) : aprobMatch ? (
                            <span className="mq-badge badge-parcial" title="Aprobación creada, pendiente de aprobación de Ventas">
                              <i className="fa-solid fa-pen-nib"></i> Aprob. Pend. ({aprobMatch.consecutivo})
                            </span>
                          ) : (
                            <span className="mq-badge badge-pendiente" title="No existe en el catálogo: requiere diseño y aprobación de Ventas">
                              <i className="fa-solid fa-triangle-exclamation"></i> Requiere Aprobación
                            </span>
                          )
                        )}
                      </div>
                      <div style={{ fontSize: '0.78rem', color: '#475569', marginTop: '2px' }}>
                        {item.medida ? `Medida: ${normalizeMedida(item.medida)}` : ''}
                        {item.fechaProgramada && item.fechaProgramada !== item.fechaSolicitud
                          ? `${item.medida ? ' • ' : ''}Prog: ${formatDateCO(item.fechaProgramada)}`
                          : ''}
                      </div>
                      {item.observacion && (
                        <div style={{ fontSize: '0.76rem', color: '#475569', marginTop: '2px', fontStyle: 'italic' }}>
                          {cleanNoteText(item.observacion)}
                        </div>
                      )}
                      {item.motivoCancelacion && (
                        <div style={{ fontSize: '0.75rem', color: '#dc2626', marginTop: '2px' }}>
                          Cancelado: {item.motivoCancelacion}
                        </div>
                      )}
                    </td>
                    <td>{item.presentacion}</td>
                    <td style={{ textAlign: 'right', fontWeight: 600 }}>
                      {(item.cantidadSolicitada || 0).toLocaleString('es-CO')}
                    </td>
                    <td style={{ textAlign: 'right', fontWeight: 700, color: '#059669' }}>
                      <div>{(item.cantidadRealizada || 0).toLocaleString('es-CO')}</div>
                      {item.estado === 'Parcial' && item.cantidadSolicitada > 0 && (
                        <div style={{ marginTop: '4px' }}>
                          <div
                            style={{
                              width: '100%',
                              minWidth: '58px',
                              height: '5px',
                              background: '#e2e8f0',
                              borderRadius: '999px',
                              overflow: 'hidden',
                            }}
                          >
                            <div
                              style={{
                                width: `${Math.min(100, Math.round(((item.cantidadRealizada || 0) / item.cantidadSolicitada) * 100))}%`,
                                height: '100%',
                                background: '#0284c7',
                              }}
                            />
                          </div>
                          <div style={{ fontSize: '0.68rem', color: '#0369a1', fontWeight: 700, marginTop: '2px' }}>
                            {Math.min(100, Math.round(((item.cantidadRealizada || 0) / item.cantidadSolicitada) * 100))}%
                          </div>
                        </div>
                      )}
                    </td>
                    <td
                      style={{
                        textAlign: 'right',
                        fontWeight: 700,
                        color: faltante > 0 ? '#d97706' : '#64748b',
                      }}
                    >
                      {faltante.toLocaleString('es-CO')}
                    </td>
                    <td>
                      <span className={`mq-badge ${getEstadoBadgeClass(item.estado)}`}>{item.estado}</span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '5px', justifyContent: 'center', flexWrap: 'wrap' }}>
                        {item.estado !== 'Cumplido' && item.estado !== 'Cancelado' && (
                          <>
                            {needsAprobacion && !aprobMatch && (
                              <button
                                type="button"
                                className="mq-btn mq-btn-sm"
                                style={{ borderColor: '#f59e0b', color: '#b45309', background: '#fffbeb' }}
                                onClick={() =>
                                  onRequestAprobacion({
                                    marquillaReferencia: item.medida
                                      ? `${item.marquilla} ${normalizeMedida(item.medida)}`
                                      : item.marquilla,
                                    pedido: item.pedido,
                                    area: item.area,
                                    medida: normalizeMedida(item.medida),
                                    presentacion: item.presentacion,
                                  })
                                }
                                title="Marquilla nueva: crear Formato de Aprobación para Ventas"
                              >
                                <i className="fa-solid fa-stamp"></i> Aprobación
                              </button>
                            )}
                            <button
                              type="button"
                              className="mq-btn mq-btn-sm mq-btn-teal"
                              onClick={() => openProduceModal(item, 'abonar')}
                              title="Registrar un abono parcial (ej: 2.000 hoy y el resto mañana)"
                            >
                              <i className="fa-solid fa-plus"></i> Abonar
                            </button>
                            <button
                              type="button"
                              className="mq-btn mq-btn-sm mq-btn-success"
                              onClick={() => openProduceModal(item, 'completar')}
                              title={`Completar el faltante total (${faltante.toLocaleString('es-CO')} uds)`}
                            >
                              <i className="fa-solid fa-check"></i> Completar
                            </button>
                          </>
                        )}
                        {item.estado !== 'Cancelado' && item.estado !== 'Cumplido' && (
                          <button
                            type="button"
                            className="mq-btn mq-btn-sm"
                            onClick={() => handleCancelReq(item)}
                            title="Cancelar pedido con motivo"
                          >
                            <i className="fa-solid fa-ban"></i>
                          </button>
                        )}
                        {item.cantidadRealizada > 0 && (
                          <button
                            type="button"
                            className="mq-btn mq-btn-sm"
                            onClick={() => setHistoryItem(item)}
                            title="Ver historial de abonos y entregas de esta requisición"
                          >
                            <i className="fa-solid fa-clock-rotate-left"></i>
                          </button>
                        )}
                        <button
                          type="button"
                          className="mq-btn mq-btn-sm mq-btn-danger"
                          onClick={() => handleDeleteReq(item)}
                          title="Eliminar requisición"
                        >
                          <i className="fa-solid fa-trash"></i>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={9} style={{ padding: '24px' }}>
                  <div className="mq-empty-state">
                    <i className="fa-solid fa-filter-circle-xmark" style={{ fontSize: '1.5rem', color: '#475569' }}></i>
                    <div style={{ fontWeight: 700, color: '#0f172a' }}>
                      No hay requisiciones que coincidan con los filtros actuales
                    </div>
                    {hasActiveFilters && (
                      <button type="button" className="mq-btn mq-btn-primary mq-btn-sm" onClick={handleClearFilters}>
                        <i className="fa-solid fa-rotate-left"></i> Limpiar filtros
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <PaginationBar
        totalItems={filtered.length}
        currentPage={page}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={setPageSize}
        itemLabel="requisiciones"
      />

      {/* Modal: Historial de Abonos por Requisición */}
      {historyItem && (() => {
        const abonos = abonosByReqId.get(historyItem.id) || [];
        const falt = Math.max(0, (historyItem.cantidadSolicitada || 0) - (historyItem.cantidadRealizada || 0));
        const pct =
          historyItem.cantidadSolicitada > 0
            ? Math.min(100, Math.round(((historyItem.cantidadRealizada || 0) / historyItem.cantidadSolicitada) * 100))
            : 0;
        return (
          <div className="mq-modal-overlay" onClick={() => setHistoryItem(null)}>
            <div className="mq-modal-content" style={{ maxWidth: '580px' }} onClick={(e) => e.stopPropagation()}>
              <div className="mq-modal-header">
                <h3>
                  <i className="fa-solid fa-clock-rotate-left" style={{ color: '#0f766e', marginRight: '8px' }}></i>
                  Historial de Abonos — {historyItem.marquilla}
                </h3>
                <button type="button" className="mq-btn mq-btn-sm" onClick={() => setHistoryItem(null)}>
                  <i className="fa-solid fa-xmark"></i>
                </button>
              </div>

              <div
                style={{
                  background: '#f8fafc',
                  border: '1px solid #cbd5e1',
                  borderRadius: '10px',
                  padding: '12px 14px',
                  marginBottom: '14px',
                  fontSize: '0.84rem',
                  color: '#1e293b',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                  <span>
                    Solicitada: <strong>{(historyItem.cantidadSolicitada || 0).toLocaleString('es-CO')}</strong>
                  </span>
                  <span>
                    Realizada: <strong style={{ color: '#059669' }}>{(historyItem.cantidadRealizada || 0).toLocaleString('es-CO')}</strong>
                  </span>
                  <span>
                    Faltante: <strong style={{ color: falt > 0 ? '#b45309' : '#059669' }}>{falt.toLocaleString('es-CO')}</strong>
                  </span>
                  <span>
                    Avance: <strong>{pct}%</strong>
                  </span>
                </div>
                <div style={{ height: '6px', background: '#e2e8f0', borderRadius: '999px', overflow: 'hidden', marginTop: '8px' }}>
                  <div style={{ width: `${pct}%`, height: '100%', background: pct >= 100 ? '#059669' : '#0284c7' }} />
                </div>
              </div>

              {abonos.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '340px', overflowY: 'auto' }}>
                  {abonos.map((ab, idx) => {
                    const dest = ab.destinoEntrega || (ab.entregadoAlmacen ? 'Almacén' : 'Pendiente');
                    const fEnt = ab.fechaEntrega || ab.fechaEntregaAlmacen || '';
                    return (
                      <div
                        key={ab.id}
                        style={{
                          border: '1px solid #e2e8f0',
                          borderLeft: `4px solid ${dest === 'Almacén' ? '#059669' : dest === 'Producción' ? '#4f46e5' : '#d97706'}`,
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
                            Abono #{abonos.length - idx} — {(ab.cantidad || 0).toLocaleString('es-CO')} uds
                          </div>
                          <div style={{ fontSize: '0.77rem', color: '#475569', marginTop: '2px' }}>
                            Producido el <strong>{formatDateCO(ab.fecha)}</strong>
                            {ab.registradoPor ? ` • Por ${ab.registradoPor}` : ''}
                          </div>
                          {ab.observacion && (
                            <div style={{ fontSize: '0.76rem', color: '#475569', fontStyle: 'italic', marginTop: '3px' }}>
                              {cleanNoteText(ab.observacion)}
                            </div>
                          )}
                        </div>
                        <span
                          className={`mq-badge ${
                            dest === 'Almacén' ? 'badge-cumplido' : dest === 'Producción' ? 'badge-toalla' : 'badge-pendiente'
                          }`}
                        >
                          {dest === 'Pendiente'
                            ? 'Pendiente entrega'
                            : `${dest}${fEnt ? ` (${formatDateCO(fEnt)})` : ''}`}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="mq-empty-state" style={{ padding: '22px' }}>
                  <i className="fa-solid fa-clock-rotate-left" style={{ fontSize: '1.4rem', color: '#475569' }}></i>
                  <div style={{ fontSize: '0.86rem', color: '#475569' }}>
                    No se encontraron registros individuales vinculados (este registro puede corresponder a una importación histórica anterior).
                  </div>
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '14px' }}>
                <button type="button" className="mq-btn mq-btn-primary" onClick={() => setHistoryItem(null)}>
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Modal: Register Production Progress / Abono Parcial */}
      {producingItem && (() => {
        const faltanteActual = Math.max(0, (producingItem.cantidadSolicitada || 0) - (producingItem.cantidadRealizada || 0));
        const qtyNum = Number(prodCantidad) || 0;
        const previewRealizada = (producingItem.cantidadRealizada || 0) + qtyNum;
        const previewFaltante = Math.max(0, (producingItem.cantidadSolicitada || 0) - previewRealizada);
        const previewExcedente = Math.max(0, previewRealizada - (producingItem.cantidadSolicitada || 0));
        const seraCumplido = qtyNum > 0 && previewRealizada >= (producingItem.cantidadSolicitada || 0);

        return (
          <div className="mq-modal-overlay" onClick={() => !savingProd && setProducingItem(null)}>
            <div className="mq-modal-content" style={{ maxWidth: '540px' }} onClick={(e) => e.stopPropagation()}>
              <div className="mq-modal-header">
                <h3>
                  <i
                    className={`fa-solid ${prodMode === 'abonar' ? 'fa-layer-group' : 'fa-check-double'}`}
                    style={{ color: prodMode === 'abonar' ? '#0f766e' : '#059669', marginRight: '8px' }}
                  ></i>
                  {prodMode === 'abonar' ? 'Abonar a Requisición' : 'Completar Requisición'} — {producingItem.marquilla}
                </h3>
                <button type="button" className="mq-btn mq-btn-sm" onClick={() => setProducingItem(null)} disabled={savingProd}>
                  ✕
                </button>
              </div>

              <div
                style={{
                  background: '#f8fafc',
                  border: '1px solid #cbd5e1',
                  borderRadius: '10px',
                  padding: '12px 14px',
                  marginBottom: '14px',
                  fontSize: '0.86rem',
                  color: '#1e293b',
                }}
              >
                <div>
                  <strong>Área:</strong> {producingItem.area} • <strong>Pedido:</strong> {producingItem.pedido}
                  {producingItem.lote ? ` • Lote: ${producingItem.lote}` : ''}
                </div>
                <div style={{ marginTop: '4px' }}>
                  <strong>Solicitada:</strong> {producingItem.cantidadSolicitada.toLocaleString('es-CO')} •{' '}
                  <strong>Ya realizada:</strong> {(producingItem.cantidadRealizada || 0).toLocaleString('es-CO')} •{' '}
                  <strong>Faltante actual:</strong>{' '}
                  <span style={{ color: '#b45309', fontWeight: 700 }}>{faltanteActual.toLocaleString('es-CO')}</span>
                </div>
              </div>

              {(() => {
                const existsInCatalog = Boolean(
                  findMatchingReferencia(referencias, producingItem.marquilla, producingItem.medida)
                );
                const aprob = !existsInCatalog
                  ? findMatchingAprobacion(aprobaciones, producingItem.marquilla, producingItem.medida)
                  : null;
                if (existsInCatalog || aprob?.firma) return null;
                return (
                  <div
                    style={{
                      background: '#fffbeb',
                      border: '1px solid #fcd34d',
                      borderRadius: '10px',
                      padding: '10px 14px',
                      marginBottom: '14px',
                      fontSize: '0.82rem',
                      color: '#92400e',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '10px',
                      flexWrap: 'wrap',
                    }}
                  >
                    <span>
                      <i className="fa-solid fa-triangle-exclamation" style={{ marginRight: '6px' }}></i>
                      {aprob
                        ? `Atención: la aprobación ${aprob.consecutivo} aún está pendiente de firma por Ventas.`
                        : 'Atención: esta marquilla no figura en el catálogo ni tiene Formato de Aprobación firmado.'}
                    </span>
                    {!aprob && (
                      <button
                        type="button"
                        className="mq-btn mq-btn-sm mq-btn-teal"
                        onClick={() => {
                          const target = producingItem;
                          setProducingItem(null);
                          onRequestAprobacion({
                            marquillaReferencia: target.medida
                              ? `${target.marquilla} ${normalizeMedida(target.medida)}`
                              : target.marquilla,
                            pedido: target.pedido,
                            area: target.area,
                            medida: normalizeMedida(target.medida),
                            presentacion: target.presentacion,
                          });
                        }}
                      >
                        <i className="fa-solid fa-stamp"></i> Crear Aprobación
                      </button>
                    )}
                  </div>
                );
              })()}

              <div className="mq-form-grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
                <div className="mq-field">
                  <label>{prodMode === 'abonar' ? 'Cantidad a Abonar Hoy *' : 'Cantidad Producida Real *'}</label>
                  <input
                    type="number"
                    min="1"
                    value={prodCantidad}
                    onChange={(e) => setProdCantidad(e.target.value)}
                    placeholder={
                      faltanteActual > 1
                        ? `Ej: ${Math.floor(faltanteActual / 2)} (faltan ${faltanteActual.toLocaleString('es-CO')})`
                        : 'Cantidad producida'
                    }
                    autoFocus
                  />
                </div>
                <div className="mq-field">
                  <label>Fecha de Producción *</label>
                  <input type="date" value={prodFecha} onChange={(e) => setProdFecha(e.target.value)} />
                </div>
              </div>

              {/* Quick fill helpers */}
              {faltanteActual > 1 && (
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '-4px', marginBottom: '12px' }}>
                  <button
                    type="button"
                    className="mq-pill"
                    onClick={() => setProdCantidad(String(Math.floor(faltanteActual / 2)))}
                  >
                    50% ({Math.floor(faltanteActual / 2).toLocaleString('es-CO')} uds)
                  </button>
                  <button
                    type="button"
                    className="mq-pill"
                    onClick={() => setProdCantidad(String(faltanteActual))}
                  >
                    Todo el faltante ({faltanteActual.toLocaleString('es-CO')} uds)
                  </button>
                </div>
              )}

              {/* Live Result Preview */}
              {qtyNum > 0 && (
                <div
                  style={{
                    background: seraCumplido ? '#ecfdf5' : '#e0f2fe',
                    border: `1px solid ${seraCumplido ? '#6ee7b7' : '#7dd3fc'}`,
                    color: seraCumplido ? '#065f46' : '#0c4a6e',
                    borderRadius: '10px',
                    padding: '10px 14px',
                    marginBottom: '14px',
                    fontSize: '0.83rem',
                    fontWeight: 600,
                  }}
                >
                  <i className={`fa-solid ${seraCumplido ? 'fa-circle-check' : 'fa-clock'}`} style={{ marginRight: '6px' }}></i>
                  Acumulado tras guardar:{' '}
                  <strong>
                    {previewRealizada.toLocaleString('es-CO')} / {producingItem.cantidadSolicitada.toLocaleString('es-CO')}
                  </strong>{' '}
                  •{' '}
                  {previewFaltante > 0 ? (
                    <>
                      Quedarán <strong>{previewFaltante.toLocaleString('es-CO')}</strong> pendientes (Estado:{' '}
                      <strong>Parcial</strong>)
                    </>
                  ) : (
                    <>
                      Estado pasará a <strong>Cumplido</strong>
                      {previewExcedente > 0 ? ` (+${previewExcedente.toLocaleString('es-CO')} uds sobre lo solicitado)` : ''}
                    </>
                  )}
                </div>
              )}

              <div className="mq-field" style={{ marginBottom: '12px' }}>
                <label>Nota de Producción (Opcional)</label>
                <input
                  type="text"
                  value={prodObs}
                  onChange={(e) => setProdObs(e.target.value)}
                  placeholder="Ej: primer abono del turno, resto se termina mañana..."
                />
              </div>

              <div className="mq-field" style={{ marginBottom: '18px' }}>
                <label>Estado de Entrega</label>
                <select
                  value={prodDestinoEntrega}
                  onChange={(e) => setProdDestinoEntrega(e.target.value as DestinoEntrega)}
                >
                  <option value="Pendiente">Pendiente por entregar (marcar luego el día real de entrega)</option>
                  <option value="Almacén">Entregado a Almacén hoy ({formatDateCO(getLocalTodayStr())})</option>
                  <option value="Producción">Entregado directo a Producción hoy ({formatDateCO(getLocalTodayStr())})</option>
                </select>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button type="button" className="mq-btn" onClick={() => setProducingItem(null)} disabled={savingProd}>
                  Cancelar
                </button>
                <button
                  type="button"
                  className={`mq-btn ${prodMode === 'abonar' && !seraCumplido ? 'mq-btn-teal' : 'mq-btn-success'}`}
                  disabled={savingProd || qtyNum <= 0}
                  onClick={handleConfirmProduction}
                >
                  <i className={`fa-solid ${prodMode === 'abonar' && !seraCumplido ? 'fa-plus' : 'fa-check-double'}`}></i>
                  {savingProd
                    ? 'Guardando...'
                    : prodMode === 'abonar' && !seraCumplido
                      ? 'Registrar Abono y Sumar a Producción'
                      : 'Confirmar y Sumar a Producción Diaria'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

