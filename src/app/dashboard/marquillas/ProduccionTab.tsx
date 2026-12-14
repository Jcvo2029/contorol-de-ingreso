"use client";
import React, { useState, useMemo, useEffect } from 'react';
import { addDoc, collection, deleteDoc, doc, serverTimestamp, updateDoc, writeBatch } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import PaginationBar from './PaginationBar';
import SearchableReferenciaSelect from './SearchableReferenciaSelect';
import {
  DestinoEntrega,
  DraftSiesa,
  MarquillaArea,
  MarquillaPresentacion,
  MarquillaPrioridad,
  MarquillaProduccion,
  MarquillaReferencia,
  MarquillaRequisicion,
  MarquillaSolicitudSiesa,
} from './types';
import {
  cleanNoteText,
  findMatchingReferencia,
  findMatchingSolicitudSiesa,
  formatDateCO,
  formatMonthLabel,
  getLocalTodayStr,
  normalizeForSearch,
  normalizeMedida,
  shiftMonth,
} from './utils';

interface Props {
  produccion: MarquillaProduccion[];
  referencias: MarquillaReferencia[];
  requisiciones: MarquillaRequisicion[];
  solicitudesSiesa: MarquillaSolicitudSiesa[];
  userName: string;
  onRequestSiesa: (draft: DraftSiesa) => void;
}

function resolveEntrega(item: MarquillaProduccion): { destino: DestinoEntrega; fecha: string } {
  const destino: DestinoEntrega = item.destinoEntrega
    ? item.destinoEntrega
    : item.entregadoAlmacen
      ? 'Almacén'
      : 'Pendiente';
  const fecha = item.fechaEntrega || item.fechaEntregaAlmacen || '';
  return { destino, fecha };
}

export default function ProduccionTab({
  produccion,
  referencias,
  requisiciones,
  solicitudesSiesa,
  userName,
  onRequestSiesa,
}: Props) {
  const [showForm, setShowForm] = useState(false);
  const [showMoreFields, setShowMoreFields] = useState(false);
  const [saving, setSaving] = useState(false);

  const reqPriorityById = useMemo(() => {
    const map = new Map<string, MarquillaPrioridad>();
    requisiciones.forEach((r) => map.set(r.id, r.prioridad));
    return map;
  }, [requisiciones]);

  // Filters & pagination (by day groups)
  const [monthFilter, setMonthFilter] = useState(getLocalTodayStr().slice(0, 7)); // YYYY-MM or ''
  const [areaFilter, setAreaFilter] = useState<'Todas' | MarquillaArea>('Todas');
  const [entregaFilter, setEntregaFilter] = useState<'Todas' | DestinoEntrega>('Todas');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(5);

  // Audited revert modal state
  const [revertingItem, setRevertingItem] = useState<MarquillaProduccion | null>(null);
  const [revertMotivo, setRevertMotivo] = useState('');
  const [reverting, setReverting] = useState(false);

  // Bulk delivery selection state (only pending rows)
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkDelivering, setBulkDelivering] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  useEffect(() => {
    setPage(1);
  }, [monthFilter, areaFilter, entregaFilter, search]);

  // Keep selectedIds clean if items are delivered or removed
  useEffect(() => {
    const pendingSet = new Set(
      produccion.filter((p) => resolveEntrega(p).destino === 'Pendiente').map((p) => p.id)
    );
    setSelectedIds((prev) => {
      const next = prev.filter((id) => pendingSet.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [produccion]);

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleSelectDayPending = (pendingIds: string[]) => {
    const allSelected = pendingIds.length > 0 && pendingIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      const removeSet = new Set(pendingIds);
      setSelectedIds((prev) => prev.filter((id) => !removeSet.has(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...pendingIds])));
    }
  };

  const selectedUnitsTotal = useMemo(() => {
    const sel = new Set(selectedIds);
    return produccion.reduce((acc, p) => acc + (sel.has(p.id) ? Number(p.cantidad) || 0 : 0), 0);
  }, [produccion, selectedIds]);

  const handleBulkEntrega = async (destino: 'Almacén' | 'Producción') => {
    if (selectedIds.length === 0) return;
    setBulkDelivering(true);
    const clickDay = getLocalTodayStr();
    const count = selectedIds.length;
    try {
      const batch = writeBatch(db);
      for (const id of selectedIds) {
        if (destino === 'Almacén') {
          batch.update(doc(db, 'marquillas_produccion', id), {
            destinoEntrega: 'Almacén',
            fechaEntrega: clickDay,
            entregadoAlmacen: true,
            fechaEntregaAlmacen: clickDay,
          });
        } else {
          batch.update(doc(db, 'marquillas_produccion', id), {
            destinoEntrega: 'Producción',
            fechaEntrega: clickDay,
            entregadoAlmacen: false,
            fechaEntregaAlmacen: '',
          });
        }
      }
      await batch.commit();
      setSelectedIds([]);
      const msg = `${count} ${count === 1 ? 'registro entregado' : 'registros entregados'} a ${destino} (${formatDateCO(clickDay)}).`;
      setToastMsg(msg);
      setTimeout(() => setToastMsg((cur) => (cur === msg ? null : cur)), 4000);
    } catch (err: any) {
      alert('Error en entrega masiva: ' + (err.message || 'Error'));
    } finally {
      setBulkDelivering(false);
    }
  };

  // Direct production form
  const [fecha, setFecha] = useState(getLocalTodayStr());
  const [area, setArea] = useState<MarquillaArea>('Toalla');
  const [pedido, setPedido] = useState('LINEA');
  const [marquilla, setMarquilla] = useState('');
  const [medida, setMedida] = useState('');
  const [lote, setLote] = useState('');
  const [cantidadSolicitada, setCantidadSolicitada] = useState('');
  const [cantidad, setCantidad] = useState('');
  const [presentacion, setPresentacion] = useState<MarquillaPresentacion>('Cortadas');
  const [prioridad, setPrioridad] = useState<MarquillaPrioridad>('Normal');
  const [destinoEntrega, setDestinoEntrega] = useState<DestinoEntrega>('Pendiente');
  const [observacion, setObservacion] = useState('');

  const filtered = useMemo(() => {
    const q = normalizeForSearch(search);
    return produccion.filter((p) => {
      if (monthFilter && !(p.fecha || '').startsWith(monthFilter)) return false;
      if (areaFilter !== 'Todas' && p.area !== areaFilter) return false;
      if (entregaFilter !== 'Todas' && resolveEntrega(p).destino !== entregaFilter) return false;
      if (!q) return true;
      return (
        normalizeForSearch(p.marquilla).includes(q) ||
        normalizeForSearch(p.medida).includes(q) ||
        normalizeForSearch(p.lote).includes(q) ||
        normalizeForSearch(p.pedido).includes(q) ||
        normalizeForSearch(p.observacion).includes(q)
      );
    });
  }, [produccion, monthFilter, areaFilter, entregaFilter, search]);

  // Group by date descending
  const groupedByDate = useMemo(() => {
    const map = new Map<string, MarquillaProduccion[]>();
    filtered.forEach((p) => {
      const key = p.fecha || 'Sin fecha';
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(p);
    });
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [filtered]);

  const totals = useMemo(() => {
    let total = 0;
    let toalla = 0;
    let hamaca = 0;
    let maquila = 0;
    filtered.forEach((p) => {
      const c = Number(p.cantidad) || 0;
      total += c;
      if (p.area === 'Toalla') toalla += c;
      else if (p.area === 'Hamaca') hamaca += c;
      else maquila += c;
    });
    return { total, toalla, hamaca, maquila };
  }, [filtered]);

  // Acumulado general de TODOS los meses y desglose mes a mes
  const allMonthsSummary = useMemo(() => {
    const byMonth = new Map<string, number>();
    let grandTotal = 0;
    produccion.forEach((p) => {
      const qty = Number(p.cantidad) || 0;
      grandTotal += qty;
      const ym = (p.fecha || '').slice(0, 7);
      if (/^\d{4}-\d{2}$/.test(ym)) {
        byMonth.set(ym, (byMonth.get(ym) || 0) + qty);
      }
    });
    const months = Array.from(byMonth.entries()).sort((a, b) => b[0].localeCompare(a[0]));
    return { grandTotal, months };
  }, [produccion]);

  const showGrandTotalCard =
    allMonthsSummary.months.length > 1 || (monthFilter !== '' && allMonthsSummary.grandTotal !== totals.total);

  const hasActiveFilters =
    search.trim() !== '' || areaFilter !== 'Todas' || entregaFilter !== 'Todas' || monthFilter !== '';

  const handleClearFilters = () => {
    setSearch('');
    setAreaFilter('Todas');
    setEntregaFilter('Todas');
    setMonthFilter('');
  };

  const handleCreateDirect = async (e: React.FormEvent) => {
    e.preventDefault();
    const qty = Number(cantidad);
    const qtySol = Number(cantidadSolicitada);
    if (!marquilla.trim() || !qty || qty <= 0) {
      alert('Ingresa la marquilla y una cantidad producida real válida.');
      return;
    }

    setSaving(true);
    try {
      const clickDay = getLocalTodayStr();
      const isAlmacen = destinoEntrega === 'Almacén';
      const isDelivered = destinoEntrega !== 'Pendiente';
      const payload: Record<string, any> = {
        fecha: fecha || clickDay,
        area,
        pedido: pedido.trim() || 'LINEA',
        marquilla: marquilla.trim().toUpperCase(),
        medida: normalizeMedida(medida),
        lote: lote.trim(),
        cantidad: qty,
        presentacion,
        prioridad,
        destinoEntrega,
        fechaEntrega: isDelivered ? clickDay : '',
        entregadoAlmacen: isAlmacen,
        fechaEntregaAlmacen: isAlmacen ? clickDay : '',
        observacion: cleanNoteText(observacion),
        enCalendario: true,
        registradoPor: userName,
        createdAt: serverTimestamp(),
      };
      if (qtySol > 0) {
        payload.cantidadSolicitada = qtySol;
      }
      await addDoc(collection(db, 'marquillas_produccion'), payload);
      setMarquilla('');
      setMedida('');
      setLote('');
      setCantidadSolicitada('');
      setCantidad('');
      setPrioridad('Normal');
      setObservacion('');
      setDestinoEntrega('Pendiente');
      setShowForm(false);
    } catch (err: any) {
      alert('Error registrando producción: ' + (err.message || 'Error'));
    } finally {
      setSaving(false);
    }
  };

  const handleMarkEntrega = async (item: MarquillaProduccion, destino: 'Almacén' | 'Producción') => {
    const clickDay = getLocalTodayStr(); // Captura siempre el día exacto en que se hace clic
    try {
      if (destino === 'Almacén') {
        await updateDoc(doc(db, 'marquillas_produccion', item.id), {
          destinoEntrega: 'Almacén',
          fechaEntrega: clickDay,
          entregadoAlmacen: true,
          fechaEntregaAlmacen: clickDay,
        });
      } else {
        await updateDoc(doc(db, 'marquillas_produccion', item.id), {
          destinoEntrega: 'Producción',
          fechaEntrega: clickDay,
          entregadoAlmacen: false,
          fechaEntregaAlmacen: '',
        });
      }
    } catch (err: any) {
      alert('Error actualizando entrega: ' + (err.message || 'Error'));
    }
  };

  const handleConfirmRevert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revertingItem) return;
    const prevEntrega = resolveEntrega(revertingItem);
    setReverting(true);
    try {
      await updateDoc(doc(db, 'marquillas_produccion', revertingItem.id), {
        destinoEntrega: 'Pendiente',
        fechaEntrega: '',
        entregadoAlmacen: false,
        fechaEntregaAlmacen: '',
        ultimaReversion: {
          motivo: cleanNoteText(revertMotivo) || 'Reversión confirmada desde Producción Diaria',
          revertidoPor: userName,
          fechaReversion: getLocalTodayStr(),
          destinoAnterior: prevEntrega.destino,
        },
      });
      setRevertingItem(null);
      setRevertMotivo('');
    } catch (err: any) {
      alert('Error revirtiendo entrega: ' + (err.message || 'Error'));
    } finally {
      setReverting(false);
    }
  };

  const handleDelete = async (item: MarquillaProduccion) => {
    if (resolveEntrega(item).destino !== 'Pendiente') {
      alert('Este registro ya fue entregado y está protegido contra borrado. Revierta primero su estado de entrega.');
      return;
    }
    if (!confirm(`¿Eliminar este registro pendiente de producción (${item.cantidad} uds de ${item.marquilla})?`)) return;
    try {
      await deleteDoc(doc(db, 'marquillas_produccion', item.id));
    } catch (err: any) {
      alert('Error eliminando registro: ' + (err.message || 'Error'));
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'Fecha Producción',
      'Área',
      'Pedido',
      'Marquilla',
      'Medida',
      'Lote',
      'Presentación',
      'Cantidad Solicitada',
      'Cantidad Producida Real',
      'Destino Entrega',
      'Fecha Entrega',
      'Notas',
    ];
    const rows = filtered.map((p) => {
      const ent = resolveEntrega(p);
      return [
        formatDateCO(p.fecha),
        p.area,
        p.pedido,
        p.marquilla,
        normalizeMedida(p.medida),
        p.lote,
        p.presentacion,
        p.cantidadSolicitada ?? '',
        p.cantidad,
        ent.destino === 'Producción' ? 'Directo a Producción' : ent.destino,
        ent.fecha ? formatDateCO(ent.fecha) : '',
        cleanNoteText(p.observacion),
      ]
        .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
        .join(',');
    });
    const csv = '\uFEFF' + [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `relacion_diaria_marquillas_${monthFilter || 'historico'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const paginatedDays = useMemo(() => {
    const start = (page - 1) * pageSize;
    return groupedByDate.slice(start, start + pageSize);
  }, [groupedByDate, page, pageSize]);

  const todayFormatted = formatDateCO(getLocalTodayStr());

  return (
    <div className="mq-card">
      <div className="mq-card-header">
        <h3>
          <i className="fa-solid fa-chart-column" style={{ color: '#0f766e' }}></i>
          Relación Diaria de Producción de Marquillas
        </h3>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button type="button" className="mq-btn" onClick={handleExportCsv}>
            <i className="fa-solid fa-file-excel" style={{ color: '#059669' }}></i> Exportar CSV
          </button>
          <button
            type="button"
            className="mq-btn mq-btn-primary"
            onClick={() => {
              setShowMoreFields(false);
              setShowForm(true);
            }}
          >
            <i className="fa-solid fa-plus"></i>
            Registrar Producción Directa
          </button>
        </div>
      </div>

      {showForm && (
        <div className="mq-modal-overlay" onClick={() => !saving && setShowForm(false)}>
          <div className="mq-modal-content" style={{ maxWidth: '580px' }} onClick={(e) => e.stopPropagation()}>
            <div className="mq-modal-header">
              <h3>
                <i className="fa-solid fa-chart-column" style={{ color: '#0f766e', marginRight: '8px' }}></i>
                Registrar Producción Directa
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
            <form onSubmit={handleCreateDirect}>
              {/* Campos esenciales */}
              <div className="mq-field" style={{ marginBottom: '12px' }}>
                <label>Marquilla / Referencia *</label>
                <SearchableReferenciaSelect
                  value={marquilla}
                  referencias={referencias}
                  onChangeText={setMarquilla}
                  onSelectReferencia={(found) => {
                    setMarquilla(found.referencia);
                    if (found.medida) setMedida(normalizeMedida(found.medida));
                    if (found.presentacion) setPresentacion(found.presentacion);
                    setArea(found.area);
                  }}
                  placeholder="Buscar referencia (Ej: ANDU, TELARY...)"
                />
              </div>

              <div className="mq-form-grid" style={{ gridTemplateColumns: '1fr 1fr', marginBottom: '12px' }}>
                <div className="mq-field">
                  <label>Cantidad Producida *</label>
                  <input
                    type="number"
                    min="1"
                    value={cantidad}
                    onChange={(e) => setCantidad(e.target.value)}
                    placeholder="Ej: 2000"
                    required
                  />
                </div>
                <div className="mq-field">
                  <label>Fecha *</label>
                  <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} required />
                </div>
                <div className="mq-field">
                  <label>Área / Línea *</label>
                  <select value={area} onChange={(e) => setArea(e.target.value as MarquillaArea)}>
                    <option value="Toalla">Toalla</option>
                    <option value="Hamaca">Hamaca</option>
                    <option value="Maquila / Otras">Maquila / Otras</option>
                  </select>
                </div>
                <div className="mq-field">
                  <label>Estado de Entrega</label>
                  <select value={destinoEntrega} onChange={(e) => setDestinoEntrega(e.target.value as DestinoEntrega)}>
                    <option value="Pendiente">Pendiente por entregar</option>
                    <option value="Almacén">Entregado a Almacén hoy ({todayFormatted})</option>
                    <option value="Producción">Directo a Producción hoy ({todayFormatted})</option>
                  </select>
                </div>
              </div>

              {/* Desplegable de campos opcionales */}
              <div style={{ marginBottom: '14px' }}>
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
                    {showMoreFields ? 'Ocultar detalles opcionales' : 'Más detalles (Medida, Lote, Presentación, Prioridad, Notas)'}
                  </span>
                  <span style={{ fontSize: '0.74rem', color: '#64748b' }}>
                    {[medida && normalizeMedida(medida), presentacion, prioridad === 'Prioridad' ? '⚡ Prioridad' : '']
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
                          placeholder="Ej: 35x60"
                        />
                      </div>
                      <div className="mq-field">
                        <label>Presentación</label>
                        <select value={presentacion} onChange={(e) => setPresentacion(e.target.value as MarquillaPresentacion)}>
                          <option value="Cortadas">Cortadas</option>
                          <option value="Rollo">Rollo</option>
                          <option value="Mixto">Mixto</option>
                        </select>
                      </div>
                      <div className="mq-field">
                        <label>Lote</label>
                        <input type="text" value={lote} onChange={(e) => setLote(e.target.value)} placeholder="Opcional" />
                      </div>
                      <div className="mq-field">
                        <label>Pedido</label>
                        <input type="text" value={pedido} onChange={(e) => setPedido(e.target.value)} placeholder="LINEA / N°" />
                      </div>
                      <div className="mq-field">
                        <label>Cantidad Solicitada</label>
                        <input
                          type="number"
                          min="1"
                          value={cantidadSolicitada}
                          onChange={(e) => setCantidadSolicitada(e.target.value)}
                          placeholder="Si difiere de la producida"
                        />
                      </div>
                      <div className="mq-field">
                        <label>Prioridad</label>
                        <select value={prioridad} onChange={(e) => setPrioridad(e.target.value as MarquillaPrioridad)}>
                          <option value="Normal">Normal (Almacén)</option>
                          <option value="Prioridad">Prioridad (Directo Producción)</option>
                        </select>
                      </div>
                    </div>
                    <div className="mq-field">
                      <label>Notas / Observaciones</label>
                      <input
                        type="text"
                        value={observacion}
                        onChange={(e) => setObservacion(e.target.value)}
                        placeholder="Detalle de corte o entrega..."
                      />
                    </div>
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', paddingTop: '12px', borderTop: '1px solid #e2e8f0' }}>
                <button type="button" className="mq-btn" onClick={() => setShowForm(false)} disabled={saving}>
                  Cancelar
                </button>
                <button type="submit" className="mq-btn mq-btn-success" disabled={saving}>
                  <i className="fa-solid fa-check"></i> {saving ? 'Guardando...' : 'Guardar Registro'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Toolbar */}
      <div className="mq-toolbar">
        <div className="mq-search">
          <i className="fa-solid fa-magnifying-glass"></i>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar marquilla, medida (ej. 70x140), lote o nota..."
          />
        </div>

        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            background: '#f8fafc',
            border: '1px solid #cbd5e1',
            borderRadius: '10px',
            padding: '4px 6px',
          }}
        >
          <button
            type="button"
            className="mq-btn mq-btn-sm"
            onClick={() => setMonthFilter((m) => shiftMonth(m, -1))}
            title="Mes anterior"
            style={{ padding: '6px 9px' }}
          >
            <i className="fa-solid fa-chevron-left"></i>
          </button>

          <input
            type="month"
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            title="Elegir mes específico"
            style={{
              padding: '5px 8px',
              borderRadius: '7px',
              border: '1px solid #cbd5e1',
              fontSize: '0.84rem',
              fontWeight: 600,
              color: '#0f172a',
              background: 'white',
            }}
          />

          <button
            type="button"
            className="mq-btn mq-btn-sm"
            onClick={() => setMonthFilter((m) => shiftMonth(m, 1))}
            title="Mes siguiente"
            style={{ padding: '6px 9px' }}
          >
            <i className="fa-solid fa-chevron-right"></i>
          </button>

          <button
            type="button"
            className={`mq-pill ${monthFilter === '' ? 'active' : ''}`}
            onClick={() => setMonthFilter(monthFilter === '' ? getLocalTodayStr().slice(0, 7) : '')}
            style={{ marginLeft: '2px' }}
          >
            Todos los meses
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
          {(['Todas', 'Pendiente', 'Almacén', 'Producción'] as const).map((ent) => (
            <button
              key={ent}
              type="button"
              className={`mq-pill ${entregaFilter === ent ? 'active' : ''}`}
              onClick={() => setEntregaFilter(ent)}
            >
              {ent === 'Todas' ? 'Entrega: Todas' : ent}
            </button>
          ))}
        </div>
      </div>

      {/* Consolidated Totals Row (no redundant repetition when single month) */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
          gap: '12px',
          marginBottom: '16px',
        }}
      >
        <div style={{ background: '#0f172a', color: 'white', borderRadius: '10px', padding: '12px 16px' }}>
          <div style={{ fontSize: '0.73rem', color: '#cbd5e1', fontWeight: 700, textTransform: 'uppercase' }}>
            {monthFilter ? `Total ${formatMonthLabel(monthFilter)}` : 'Total Filtrado'}
          </div>
          <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#CFE114' }}>
            {totals.total.toLocaleString('es-CO')} uds
          </div>
        </div>
        {showGrandTotalCard && (
          <div style={{ background: '#0f766e', color: 'white', borderRadius: '10px', padding: '12px 16px' }}>
            <div style={{ fontSize: '0.73rem', color: '#ccfbf1', fontWeight: 700, textTransform: 'uppercase' }}>
              Histórico ({allMonthsSummary.months.length} {allMonthsSummary.months.length === 1 ? 'mes' : 'meses'})
            </div>
            <div style={{ fontSize: '1.35rem', fontWeight: 800 }}>
              {allMonthsSummary.grandTotal.toLocaleString('es-CO')} uds
            </div>
          </div>
        )}
        <div style={{ background: '#eff6ff', border: '1px solid #dbeafe', borderRadius: '10px', padding: '12px 16px' }}>
          <div style={{ fontSize: '0.73rem', color: '#1d4ed8', fontWeight: 700, textTransform: 'uppercase' }}>Toalla</div>
          <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#1e3a8a' }}>
            {totals.toalla.toLocaleString('es-CO')}
          </div>
        </div>
        <div style={{ background: '#fdf2f8', border: '1px solid #fce7f3', borderRadius: '10px', padding: '12px 16px' }}>
          <div style={{ fontSize: '0.73rem', color: '#be185d', fontWeight: 700, textTransform: 'uppercase' }}>Hamaca</div>
          <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#831843' }}>
            {totals.hamaca.toLocaleString('es-CO')}
          </div>
        </div>
        <div style={{ background: '#f5f3ff', border: '1px solid #ede9fe', borderRadius: '10px', padding: '12px 16px' }}>
          <div style={{ fontSize: '0.73rem', color: '#6d28d9', fontWeight: 700, textTransform: 'uppercase' }}>Maquila / Otras</div>
          <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#4c1d95' }}>
            {totals.maquila.toLocaleString('es-CO')}
          </div>
        </div>
      </div>

      {/* Quick Monthly Breakdown Strip (shown only when there are 2+ months to compare) */}
      {allMonthsSummary.months.length > 1 && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            flexWrap: 'wrap',
            background: '#f8fafc',
            border: '1px solid #cbd5e1',
            borderRadius: '10px',
            padding: '10px 14px',
            marginBottom: '18px',
          }}
        >
          <span style={{ fontSize: '0.76rem', fontWeight: 700, color: '#334155', textTransform: 'uppercase', marginRight: '4px' }}>
            Comparar meses:
          </span>
          <button
            type="button"
            className={`mq-pill ${monthFilter === '' ? 'active' : ''}`}
            onClick={() => setMonthFilter('')}
          >
            Todos ({allMonthsSummary.grandTotal.toLocaleString('es-CO')})
          </button>
          {allMonthsSummary.months.map(([ym, qty]) => (
            <button
              key={ym}
              type="button"
              className={`mq-pill ${monthFilter === ym ? 'active' : ''}`}
              onClick={() => setMonthFilter(ym)}
            >
              {formatMonthLabel(ym)}: <strong>{qty.toLocaleString('es-CO')}</strong>
            </button>
          ))}
        </div>
      )}

      {/* Bulk Delivery Action Bar */}
      {toastMsg && (
        <div
          style={{
            position: 'fixed',
            bottom: '24px',
            right: '24px',
            zIndex: 3500,
            background: '#ecfdf5',
            border: '1px solid #6ee7b7',
            color: '#065f46',
            borderRadius: '12px',
            padding: '12px 16px',
            boxShadow: '0 12px 28px rgba(15, 23, 42, 0.16)',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            fontSize: '0.86rem',
            fontWeight: 600,
          }}
        >
          <i className="fa-solid fa-circle-check"></i>
          <span>{toastMsg}</span>
        </div>
      )}

      {selectedIds.length > 0 && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '10px',
            background: '#0f172a',
            color: 'white',
            borderRadius: '12px',
            padding: '11px 16px',
            marginBottom: '14px',
            boxShadow: '0 6px 18px rgba(15, 23, 42, 0.18)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '0.86rem' }}>
            <span
              style={{
                background: '#CFE114',
                color: '#0f172a',
                fontWeight: 800,
                padding: '3px 9px',
                borderRadius: '999px',
                fontSize: '0.78rem',
              }}
            >
              {selectedIds.length} {selectedIds.length === 1 ? 'seleccionado' : 'seleccionados'}
            </span>
            <span style={{ color: '#e2e8f0' }}>
              Total: <strong>{selectedUnitsTotal.toLocaleString('es-CO')} uds</strong> • Fecha de entrega:{' '}
              <strong>{todayFormatted}</strong>
            </span>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="mq-btn mq-btn-sm mq-btn-success"
              disabled={bulkDelivering}
              onClick={() => handleBulkEntrega('Almacén')}
            >
              <i className="fa-solid fa-warehouse"></i>{' '}
              {bulkDelivering ? 'Entregando...' : `Entregar a Almacén (${selectedIds.length})`}
            </button>
            <button
              type="button"
              className="mq-btn mq-btn-sm mq-btn-indigo"
              disabled={bulkDelivering}
              onClick={() => handleBulkEntrega('Producción')}
            >
              <i className="fa-solid fa-industry"></i>{' '}
              {bulkDelivering ? 'Entregando...' : `Directo a Producción (${selectedIds.length})`}
            </button>
            <button
              type="button"
              className="mq-btn mq-btn-sm"
              disabled={bulkDelivering}
              onClick={() => setSelectedIds([])}
            >
              Limpiar
            </button>
          </div>
        </div>
      )}

      {/* Grouped Daily Production Tables */}
      {paginatedDays.length > 0 ? (
        paginatedDays.map(([dateKey, items]) => {
          const dayTotal = items.reduce((s, it) => s + (Number(it.cantidad) || 0), 0);
          const pendingDayIds = items.filter((it) => resolveEntrega(it).destino === 'Pendiente').map((it) => it.id);
          const allDaySelected = pendingDayIds.length > 0 && pendingDayIds.every((id) => selectedIds.includes(id));
          return (
            <div className="prod-day-group" key={dateKey}>
              <div className="prod-day-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <span>
                    <i className="fa-regular fa-calendar" style={{ marginRight: '7px', color: '#0f766e' }}></i>
                    {formatDateCO(dateKey)}
                  </span>
                  {pendingDayIds.length > 0 && (
                    <label
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        fontSize: '0.76rem',
                        fontWeight: 600,
                        color: '#334155',
                        cursor: 'pointer',
                        background: 'white',
                        padding: '3px 9px',
                        borderRadius: '999px',
                        border: '1px solid #cbd5e1',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={allDaySelected}
                        onChange={() => toggleSelectDayPending(pendingDayIds)}
                      />
                      <span>Seleccionar pendientes ({pendingDayIds.length})</span>
                    </label>
                  )}
                </div>
                <span style={{ color: '#0f766e' }}>
                  Subtotal del día: {dayTotal.toLocaleString('es-CO')} marquillas ({items.length}{' '}
                  {items.length === 1 ? 'ítem' : 'ítems'})
                </span>
              </div>
              <div className="mq-table-wrap">
                <table className="mq-table mq-prod-table">
                  <colgroup>
                    <col style={{ width: '4%' }} />
                    <col style={{ width: '9%' }} />
                    <col style={{ width: '20%' }} />
                    <col style={{ width: '11%' }} />
                    <col style={{ width: '9%' }} />
                    <col style={{ width: '10%' }} />
                    <col style={{ width: '14%' }} />
                    <col style={{ width: '17%' }} />
                    <col style={{ width: '6%' }} />
                  </colgroup>
                  <thead>
                    <tr>
                      <th style={{ textAlign: 'center' }}>
                        {pendingDayIds.length > 0 && (
                          <input
                            type="checkbox"
                            checked={allDaySelected}
                            onChange={() => toggleSelectDayPending(pendingDayIds)}
                            title="Seleccionar todos los pendientes de este día"
                          />
                        )}
                      </th>
                      <th>Área</th>
                      <th>Marquilla / Referencia</th>
                      <th>Medida / Lote</th>
                      <th>Presentación</th>
                      <th style={{ textAlign: 'right' }}>Producido</th>
                      <th>Notas</th>
                      <th>Entrega</th>
                      <th style={{ textAlign: 'center' }}>Acción</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((p) => {
                      const entrega = resolveEntrega(p);
                      const isDelivered = entrega.destino !== 'Pendiente';
                      const isChecked = selectedIds.includes(p.id);
                      const cleanedMedida = normalizeMedida(p.medida);
                      const cleanedNote = cleanNoteText(p.observacion);
                      const esPrioridad =
                        p.prioridad === 'Prioridad' ||
                        (p.requisicionId ? reqPriorityById.get(p.requisicionId) === 'Prioridad' : false) ||
                        /\bprioridad\b/i.test(p.observacion || '');
                      const refMatch = findMatchingReferencia(referencias, p.marquilla, p.medida);
                      const solMatch = findMatchingSolicitudSiesa(solicitudesSiesa, p.marquilla, p.medida);
                      const siesaCode = refMatch?.codigoSiesa || (solMatch?.estado === 'Creada' ? solMatch.codigoSiesa : '');
                      const siesaPendiente = !siesaCode && solMatch?.estado === 'Pendiente';
                      return (
                        <tr key={p.id} style={isChecked ? { background: '#f0fdfa' } : undefined}>
                          <td style={{ textAlign: 'center' }}>
                            {!isDelivered ? (
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => toggleSelectOne(p.id)}
                                title="Seleccionar para entrega masiva"
                                style={{ cursor: 'pointer' }}
                              />
                            ) : (
                              <i className="fa-solid fa-check" style={{ color: '#10b981', fontSize: '0.75rem' }} title="Ya entregado"></i>
                            )}
                          </td>
                          <td>
                            <span
                              className={`mq-badge ${
                                p.area === 'Toalla'
                                  ? 'badge-toalla'
                                  : p.area === 'Hamaca'
                                    ? 'badge-hamaca'
                                    : 'badge-maquila'
                              }`}
                            >
                              {p.area}
                            </span>
                          </td>
                          <td>
                            <strong className="mq-clamp-2" title={p.marquilla}>
                              {p.marquilla}
                            </strong>
                            <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap', marginTop: '4px', alignItems: 'center' }}>
                              {esPrioridad && (
                                <span
                                  className="mq-badge badge-prioridad"
                                  style={{ fontSize: '0.68rem', padding: '2px 6px' }}
                                  title="Prioridad: se recomienda entrega directa a Producción"
                                >
                                  <i className="fa-solid fa-bolt"></i> Prioridad
                                </span>
                              )}
                              {siesaCode ? (
                                <span
                                  className="mq-badge badge-cumplido"
                                  style={{ fontSize: '0.68rem', padding: '2px 6px' }}
                                  title={`Código SIESA: ${siesaCode}`}
                                >
                                  <i className="fa-solid fa-database"></i> SIESA ✓
                                </span>
                              ) : siesaPendiente ? (
                                <span
                                  className="mq-badge badge-pendiente"
                                  style={{ fontSize: '0.68rem', padding: '2px 6px' }}
                                  title="Solicitud de creación en SIESA en trámite"
                                >
                                  <i className="fa-solid fa-clock"></i> SIESA pendiente
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onRequestSiesa({
                                      marquillaSolicitada: cleanedMedida
                                        ? `${p.marquilla} ${cleanedMedida}`
                                        : p.marquilla,
                                      referenciaId: refMatch?.id,
                                    })
                                  }
                                  style={{
                                    border: '1px dashed #d97706',
                                    background: '#fffbeb',
                                    color: '#b45309',
                                    borderRadius: '999px',
                                    padding: '1px 7px',
                                    fontSize: '0.68rem',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '3px',
                                  }}
                                  title="No registra código en SIESA: clic para solicitar creación en SIESA"
                                >
                                  <i className="fa-solid fa-plus"></i> Solicitar SIESA
                                </button>
                              )}
                            </div>
                          </td>
                          <td>
                            <span style={{ fontWeight: 600 }}>{cleanedMedida || '---'}</span>
                            {p.lote && <div style={{ fontSize: '0.75rem', color: '#475569' }}>Lote: {p.lote}</div>}
                          </td>
                          <td>{p.presentacion}</td>
                          <td style={{ textAlign: 'right' }}>
                            <div style={{ fontWeight: 800, color: '#0f172a' }}>
                              {(p.cantidad || 0).toLocaleString('es-CO')}
                            </div>
                            {p.cantidadSolicitada && p.cantidadSolicitada !== p.cantidad && (
                              <div
                                style={{ fontSize: '0.72rem', fontWeight: 600, color: '#475569' }}
                                title="Cantidad solicitada originalmente"
                              >
                                Sol: {p.cantidadSolicitada.toLocaleString('es-CO')}
                              </div>
                            )}
                          </td>
                          <td>
                            {cleanedNote ? (
                              <div
                                className="mq-clamp-2"
                                title={cleanedNote}
                                style={{ fontSize: '0.8rem', color: '#475569', lineHeight: 1.35 }}
                              >
                                {cleanedNote}
                              </div>
                            ) : (
                              <span style={{ color: '#64748b', fontSize: '0.8rem' }}>—</span>
                            )}
                          </td>
                          <td>
                            {!isDelivered ? (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
                                  {esPrioridad ? (
                                    <>
                                      <button
                                        type="button"
                                        className="mq-btn mq-btn-sm mq-btn-indigo"
                                        style={{ boxShadow: '0 0 0 2px rgba(79, 70, 229, 0.25)' }}
                                        onClick={() => handleMarkEntrega(p, 'Producción')}
                                        title={`Prioridad — Entrega directa sugerida a Producción hoy (${todayFormatted})`}
                                      >
                                        <i className="fa-solid fa-bolt"></i> Producción
                                      </button>
                                      <button
                                        type="button"
                                        className="mq-btn mq-btn-sm"
                                        onClick={() => handleMarkEntrega(p, 'Almacén')}
                                        title={`Marcar entregado a Almacén hoy (${todayFormatted})`}
                                      >
                                        <i className="fa-solid fa-warehouse"></i> Almacén
                                      </button>
                                    </>
                                  ) : (
                                    <>
                                      <button
                                        type="button"
                                        className="mq-btn mq-btn-sm mq-btn-success"
                                        onClick={() => handleMarkEntrega(p, 'Almacén')}
                                        title={`Flujo estándar — Entregar a Almacén hoy (${todayFormatted})`}
                                      >
                                        <i className="fa-solid fa-warehouse"></i> Almacén
                                      </button>
                                      <button
                                        type="button"
                                        className="mq-btn mq-btn-sm mq-btn-indigo"
                                        onClick={() => handleMarkEntrega(p, 'Producción')}
                                        title={`Entregar directo a Producción hoy (${todayFormatted})`}
                                      >
                                        <i className="fa-solid fa-industry"></i> Producción
                                      </button>
                                    </>
                                  )}
                                </div>
                                {esPrioridad && (
                                  <span style={{ fontSize: '0.68rem', color: '#4338ca', fontWeight: 700 }}>
                                    Sugerido: Entrega directa
                                  </span>
                                )}
                              </div>
                            ) : (
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                <span
                                  className={`mq-badge ${
                                    entrega.destino === 'Almacén' ? 'badge-cumplido' : 'badge-toalla'
                                  }`}
                                  style={{ padding: '5px 9px', fontSize: '0.76rem' }}
                                >
                                  <i className={`fa-solid ${entrega.destino === 'Almacén' ? 'fa-warehouse' : 'fa-industry'}`}></i>{' '}
                                  {entrega.destino === 'Almacén' ? 'Almacén' : 'Producción'}
                                  {entrega.fecha ? ` (${formatDateCO(entrega.fecha)})` : ''}
                                </span>
                                <button
                                  type="button"
                                  className="mq-btn mq-btn-sm"
                                  onClick={() => {
                                    setRevertingItem(p);
                                    setRevertMotivo('');
                                  }}
                                  title="Revertir entrega (requiere confirmación auditada)"
                                  style={{ padding: '4px 7px' }}
                                >
                                  <i className="fa-solid fa-rotate-left"></i>
                                </button>
                              </div>
                            )}
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            {!isDelivered ? (
                              <button
                                type="button"
                                className="mq-btn mq-btn-sm mq-btn-danger"
                                onClick={() => handleDelete(p)}
                                title="Eliminar registro pendiente"
                              >
                                <i className="fa-solid fa-trash"></i>
                              </button>
                            ) : (
                              <span
                                className="mq-locked-icon"
                                title="Registro entregado (protegido contra borrado). Revierta la entrega primero si requiere eliminarlo."
                              >
                                <i className="fa-solid fa-lock"></i>
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })
      ) : (
        <div className="mq-empty-state">
          <i className="fa-solid fa-filter-circle-xmark" style={{ fontSize: '1.8rem', color: '#475569' }}></i>
          <div style={{ fontWeight: 700, fontSize: '0.96rem', color: '#0f172a' }}>
            {hasActiveFilters
              ? 'No se encontraron registros con los filtros actuales'
              : 'Aún no hay registros de producción'}
          </div>
          <div style={{ fontSize: '0.84rem', color: '#475569', maxWidth: '460px' }}>
            {hasActiveFilters
              ? 'Prueba ajustando el mes, área, estado de entrega o el término de búsqueda.'
              : 'Al producir una requisición en la pestaña Requisiciones, se agregará aquí automáticamente.'}
          </div>
          {hasActiveFilters && (
            <button type="button" className="mq-btn mq-btn-primary" onClick={handleClearFilters}>
              <i className="fa-solid fa-rotate-left"></i> Limpiar filtros
            </button>
          )}
        </div>
      )}

      <PaginationBar
        totalItems={groupedByDate.length}
        currentPage={page}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={setPageSize}
        itemLabel="días de producción"
        pageSizeOptions={[5, 10, 20, 31]}
      />

      {/* Audited Revert Confirmation Modal */}
      {revertingItem && (
        <div className="mq-modal-overlay" onClick={() => !reverting && setRevertingItem(null)}>
          <div className="mq-modal-content" style={{ maxWidth: '480px' }} onClick={(e) => e.stopPropagation()}>
            <div className="mq-modal-header">
              <h3>
                <i className="fa-solid fa-rotate-left" style={{ color: '#d97706', marginRight: '8px' }}></i>
                Revertir Estado de Entrega
              </h3>
              <button
                type="button"
                className="mq-btn mq-btn-sm"
                onClick={() => setRevertingItem(null)}
                disabled={reverting}
              >
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>

            <div
              style={{
                background: '#fffbeb',
                border: '1px solid #fde68a',
                borderRadius: '10px',
                padding: '12px 14px',
                marginBottom: '14px',
                fontSize: '0.85rem',
                color: '#78350f',
              }}
            >
              <div>
                <strong>{revertingItem.marquilla}</strong> — {(revertingItem.cantidad || 0).toLocaleString('es-CO')} uds
              </div>
              <div style={{ marginTop: '4px' }}>
                Estado actual: <strong>{resolveEntrega(revertingItem).destino}</strong>{' '}
                {resolveEntrega(revertingItem).fecha ? `(${formatDateCO(resolveEntrega(revertingItem).fecha)})` : ''}
              </div>
              <div style={{ marginTop: '6px', fontSize: '0.78rem' }}>
                Al revertir a <strong>Pendiente</strong>, esta acción quedará registrada con tu usuario ({userName}) y fecha actual.
              </div>
            </div>

            <form onSubmit={handleConfirmRevert}>
              <div className="mq-field" style={{ marginBottom: '16px' }}>
                <label>Motivo de la reversión (registro de auditoría)</label>
                <input
                  type="text"
                  value={revertMotivo}
                  onChange={(e) => setRevertMotivo(e.target.value)}
                  placeholder="Ej: Destino equivocado, corrección de cantidad..."
                  autoFocus
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button
                  type="button"
                  className="mq-btn"
                  onClick={() => setRevertingItem(null)}
                  disabled={reverting}
                >
                  Cancelar
                </button>
                <button type="submit" className="mq-btn mq-btn-danger" disabled={reverting}>
                  <i className="fa-solid fa-rotate-left"></i>{' '}
                  {reverting ? 'Revirtiendo...' : 'Confirmar Reversión'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
