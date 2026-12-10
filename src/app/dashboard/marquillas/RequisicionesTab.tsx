"use client";
import React, { useState, useMemo, useEffect } from 'react';
import { addDoc, collection, deleteDoc, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import PaginationBar from './PaginationBar';
import {
  DestinoEntrega,
  MarquillaArea,
  MarquillaPresentacion,
  MarquillaPrioridad,
  MarquillaReferencia,
  MarquillaRequisicion,
  RequisicionEstado,
} from './types';

interface Props {
  requisiciones: MarquillaRequisicion[];
  referencias: MarquillaReferencia[];
  userName: string;
}

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export default function RequisicionesTab({ requisiciones, referencias, userName }: Props) {
  const [showForm, setShowForm] = useState(false);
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
  const [fechaSolicitud, setFechaSolicitud] = useState(todayStr());
  const [pedido, setPedido] = useState('LINEA');
  const [marquilla, setMarquilla] = useState('');
  const [medida, setMedida] = useState('');
  const [lote, setLote] = useState('');
  const [fechaProgramada, setFechaProgramada] = useState(todayStr());
  const [presentacion, setPresentacion] = useState<MarquillaPresentacion>('Cortadas');
  const [prioridad, setPrioridad] = useState<MarquillaPrioridad>('Normal');
  const [cantidadSolicitada, setCantidadSolicitada] = useState('');
  const [observacion, setObservacion] = useState('');

  // Produce modal
  const [producingItem, setProducingItem] = useState<MarquillaRequisicion | null>(null);
  const [prodCantidad, setProdCantidad] = useState('');
  const [prodFecha, setProdFecha] = useState(todayStr());
  const [prodDestinoEntrega, setProdDestinoEntrega] = useState<DestinoEntrega>('Pendiente');
  const [prodObs, setProdObs] = useState('');
  const [savingProd, setSavingProd] = useState(false);

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    return requisiciones.filter((r) => {
      if (areaFilter !== 'Todas' && r.area !== areaFilter) return false;
      if (estadoFilter !== 'Todos' && r.estado !== estadoFilter) return false;
      if (onlyPriority && r.prioridad !== 'Prioridad') return false;
      if (!q) return true;
      return (
        (r.marquilla || '').toLowerCase().includes(q) ||
        (r.pedido || '').toLowerCase().includes(q) ||
        (r.medida || '').toLowerCase().includes(q) ||
        (r.lote || '').toLowerCase().includes(q) ||
        (r.observacion || '').toLowerCase().includes(q)
      );
    });
  }, [requisiciones, search, areaFilter, estadoFilter, onlyPriority]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const cant = Number(cantidadSolicitada);
    if (!marquilla.trim() || !cant || cant <= 0) {
      alert('Ingresa el nombre de la marquilla y una cantidad solicitada mayor a 0.');
      return;
    }

    setSaving(true);
    try {
      await addDoc(collection(db, 'marquillas_requisiciones'), {
        area,
        fechaSolicitud: fechaSolicitud || todayStr(),
        pedido: pedido.trim() || 'LINEA',
        marquilla: marquilla.trim().toUpperCase(),
        medida: medida.trim(),
        lote: lote.trim(),
        fechaProgramada: fechaProgramada || fechaSolicitud || todayStr(),
        presentacion,
        prioridad,
        cantidadSolicitada: cant,
        cantidadRealizada: 0,
        observacion: observacion.trim(),
        estado: 'Pendiente',
        creadoPor: userName,
        createdAt: serverTimestamp(),
      });

      setMarquilla('');
      setMedida('');
      setLote('');
      setCantidadSolicitada('');
      setObservacion('');
      setPrioridad('Normal');
      setShowForm(false);
    } catch (err: any) {
      alert('Error creando requisición: ' + (err.message || 'Error'));
    } finally {
      setSaving(false);
    }
  };

  const openProduceModal = (item: MarquillaRequisicion) => {
    const faltante = Math.max(0, (item.cantidadSolicitada || 0) - (item.cantidadRealizada || 0));
    setProducingItem(item);
    setProdCantidad(String(faltante > 0 ? faltante : item.cantidadSolicitada || ''));
    setProdFecha(todayStr());
    setProdDestinoEntrega('Pendiente');
    setProdObs('');
  };

  const handleConfirmProduction = async () => {
    if (!producingItem) return;
    const qty = Number(prodCantidad);
    if (!qty || qty <= 0) {
      alert('Ingresa una cantidad producida mayor a 0.');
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
      const clickDay = todayStr();
      const isAlmacen = prodDestinoEntrega === 'Almacén';
      const isDeliveredNow = prodDestinoEntrega !== 'Pendiente';
      await addDoc(collection(db, 'marquillas_produccion'), {
        fecha: prodFecha || clickDay,
        area: producingItem.area,
        pedido: producingItem.pedido || 'LINEA',
        marquilla: producingItem.marquilla,
        medida: producingItem.medida || '',
        lote: producingItem.lote || '',
        cantidad: qty,
        presentacion: producingItem.presentacion || 'Cortadas',
        requisicionId: producingItem.id,
        destinoEntrega: prodDestinoEntrega,
        fechaEntrega: isDeliveredNow ? clickDay : '',
        entregadoAlmacen: isAlmacen,
        fechaEntregaAlmacen: isAlmacen ? clickDay : '',
        observacion: prodObs.trim() || producingItem.observacion || '',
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
        r.fechaSolicitud, r.area, r.pedido, r.marquilla, r.medida, r.lote,
        r.fechaProgramada, r.presentacion, r.prioridad, r.cantidadSolicitada,
        r.cantidadRealizada, r.estado === 'Cancelado' ? 0 : falt, r.estado,
        r.motivoCancelacion ? `${r.observacion} [Cancelado: ${r.motivoCancelacion}]` : r.observacion,
      ]
        .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
        .join(',');
    });
    const csv = '\uFEFF' + [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `requisiciones_marquillas_${todayStr()}.csv`;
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
            onClick={() => setShowForm((v) => !v)}
          >
            <i className={`fa-solid ${showForm ? 'fa-xmark' : 'fa-plus'}`}></i>
            {showForm ? 'Cancelar' : 'Nueva Requisición'}
          </button>
        </div>
      </div>

      {showForm && (
        <form onSubmit={handleCreate} className="mq-form-box">
          <div className="mq-form-grid">
            <div className="mq-field">
              <label>Área / Línea *</label>
              <select value={area} onChange={(e) => setArea(e.target.value as MarquillaArea)}>
                <option value="Toalla">Toalla</option>
                <option value="Hamaca">Hamaca</option>
                <option value="Maquila / Otras">Maquila / Otras Áreas</option>
              </select>
            </div>
            <div className="mq-field">
              <label>Fecha Solicitud *</label>
              <input type="date" value={fechaSolicitud} onChange={(e) => setFechaSolicitud(e.target.value)} required />
            </div>
            <div className="mq-field">
              <label>Pedido / Cliente</label>
              <input
                type="text"
                value={pedido}
                onChange={(e) => setPedido(e.target.value)}
                placeholder="Ej: LINEA, 3493, NOVAVENTA, MAQUILA"
              />
            </div>
            <div className="mq-field">
              <label>Marquilla / Referencia *</label>
              <input
                type="text"
                list="catalogo-referencias-req"
                value={marquilla}
                onChange={(e) => {
                  const val = e.target.value;
                  setMarquilla(val);
                  const found = referencias.find(
                    (r) =>
                      `${r.referencia}${r.medida ? ` (${r.medida})` : ''}` === val ||
                      r.referencia.toUpperCase() === val.trim().toUpperCase()
                  );
                  if (found) {
                    setMarquilla(found.referencia);
                    if (found.medida) setMedida(found.medida);
                    if (found.presentacion) setPresentacion(found.presentacion);
                    setArea(found.area);
                  }
                }}
                placeholder="Ej: TELARY CON INSTRUCCIONES, BRH30-28..."
                required
              />
              <datalist id="catalogo-referencias-req">
                {referencias.map((r) => (
                  <option key={r.id} value={`${r.referencia}${r.medida ? ` (${r.medida})` : ''}`} />
                ))}
              </datalist>
            </div>
            <div className="mq-field">
              <label>Medida</label>
              <input
                type="text"
                value={medida}
                onChange={(e) => setMedida(e.target.value)}
                placeholder="Ej: 70X140, 160x260, UNICA"
              />
            </div>
            <div className="mq-field">
              <label>Lote (Opcional / Hamaca)</label>
              <input
                type="text"
                value={lote}
                onChange={(e) => setLote(e.target.value)}
                placeholder="Ej: 046233826"
              />
            </div>
            <div className="mq-field">
              <label>Fecha Programada</label>
              <input type="date" value={fechaProgramada} onChange={(e) => setFechaProgramada(e.target.value)} />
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
              <label>Prioridad</label>
              <select value={prioridad} onChange={(e) => setPrioridad(e.target.value as MarquillaPrioridad)}>
                <option value="Normal">Normal</option>
                <option value="Prioridad">Prioridad (Urgente)</option>
              </select>
            </div>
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
          </div>

          <div className="mq-field" style={{ marginBottom: '14px' }}>
            <label>Observaciones</label>
            <input
              type="text"
              value={observacion}
              onChange={(e) => setObservacion(e.target.value)}
              placeholder="Ej: SIN CÓDIGO DE BARRAS, NUEVA, SET ALMA..."
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
            <button type="button" className="mq-btn" onClick={() => setShowForm(false)}>
              Cancelar
            </button>
            <button type="submit" className="mq-btn mq-btn-success" disabled={saving}>
              <i className="fa-solid fa-floppy-disk"></i> {saving ? 'Guardando...' : 'Guardar Requisición'}
            </button>
          </div>
        </form>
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
                return (
                  <tr key={item.id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{item.fechaSolicitud}</div>
                      <span className={`mq-badge ${getAreaBadgeClass(item.area)}`} style={{ marginTop: '4px' }}>
                        {item.area}
                      </span>
                    </td>
                    <td>
                      <strong>{item.pedido || 'LINEA'}</strong>
                      {item.lote && (
                        <div style={{ fontSize: '0.76rem', color: '#64748b' }}>Lote: {item.lote}</div>
                      )}
                    </td>
                    <td>
                      <div style={{ fontWeight: 700, color: '#0f172a' }}>
                        {item.marquilla}
                        {item.prioridad === 'Prioridad' && (
                          <span className="mq-badge badge-prioridad" style={{ marginLeft: '6px' }}>
                            <i className="fa-solid fa-bolt"></i> Prioridad
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '2px' }}>
                        {item.medida ? `Medida: ${item.medida}` : ''}
                        {item.fechaProgramada && item.fechaProgramada !== item.fechaSolicitud
                          ? `${item.medida ? ' • ' : ''}Prog: ${item.fechaProgramada}`
                          : ''}
                      </div>
                      {item.observacion && (
                        <div style={{ fontSize: '0.76rem', color: '#475569', marginTop: '2px', fontStyle: 'italic' }}>
                          {item.observacion}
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
                      {(item.cantidadRealizada || 0).toLocaleString('es-CO')}
                    </td>
                    <td
                      style={{
                        textAlign: 'right',
                        fontWeight: 700,
                        color: faltante > 0 ? '#d97706' : '#94a3b8',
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
                          <button
                            type="button"
                            className="mq-btn mq-btn-sm mq-btn-success"
                            onClick={() => openProduceModal(item)}
                            title="Registrar avance o cumplimiento (se suma automáticamente a Producción Diaria)"
                          >
                            <i className="fa-solid fa-check"></i> Producir
                          </button>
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
                <td colSpan={9} style={{ textAlign: 'center', padding: '32px', color: '#64748b' }}>
                  No hay requisiciones que coincidan con los filtros actuales.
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

      {/* Modal: Register Production Progress */}
      {producingItem && (
        <div className="mq-modal-overlay">
          <div className="mq-modal-content" style={{ maxWidth: '520px' }}>
            <div className="mq-modal-header">
              <h3>
                <i className="fa-solid fa-industry" style={{ color: '#059669', marginRight: '8px' }}></i>
                Registrar Producción — {producingItem.marquilla}
              </h3>
              <button type="button" className="mq-btn mq-btn-sm" onClick={() => setProducingItem(null)}>
                ✕
              </button>
            </div>

            <div
              style={{
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '10px',
                padding: '12px 14px',
                marginBottom: '16px',
                fontSize: '0.86rem',
              }}
            >
              <div>
                <strong>Área:</strong> {producingItem.area} • <strong>Pedido:</strong> {producingItem.pedido}
                {producingItem.lote ? ` • Lote: ${producingItem.lote}` : ''}
              </div>
              <div style={{ marginTop: '4px' }}>
                <strong>Solicitada:</strong> {producingItem.cantidadSolicitada.toLocaleString('es-CO')} •{' '}
                <strong>Realizada:</strong> {(producingItem.cantidadRealizada || 0).toLocaleString('es-CO')} •{' '}
                <strong>Faltante:</strong>{' '}
                {Math.max(0, producingItem.cantidadSolicitada - (producingItem.cantidadRealizada || 0)).toLocaleString('es-CO')}
              </div>
            </div>

            <div className="mq-form-grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
              <div className="mq-field">
                <label>Cantidad Producida Hoy *</label>
                <input
                  type="number"
                  min="1"
                  value={prodCantidad}
                  onChange={(e) => setProdCantidad(e.target.value)}
                  autoFocus
                />
              </div>
              <div className="mq-field">
                <label>Fecha de Producción *</label>
                <input type="date" value={prodFecha} onChange={(e) => setProdFecha(e.target.value)} />
              </div>
            </div>

            <div className="mq-field" style={{ marginBottom: '12px' }}>
              <label>Nota de Producción (Opcional)</label>
              <input
                type="text"
                value={prodObs}
                onChange={(e) => setProdObs(e.target.value)}
                placeholder="Ej: 3 mil cortadas y 7 mil en rollo, entregado a señora Nacha..."
              />
            </div>

            <div className="mq-field" style={{ marginBottom: '18px' }}>
              <label>Estado de Entrega</label>
              <select
                value={prodDestinoEntrega}
                onChange={(e) => setProdDestinoEntrega(e.target.value as DestinoEntrega)}
              >
                <option value="Pendiente">Pendiente por entregar (marcar luego el día real de entrega)</option>
                <option value="Almacén">Entregado a Almacén hoy ({todayStr()})</option>
                <option value="Producción">Entregado directo a Producción hoy ({todayStr()})</option>
              </select>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button type="button" className="mq-btn" onClick={() => setProducingItem(null)}>
                Cancelar
              </button>
              <button
                type="button"
                className="mq-btn mq-btn-success"
                disabled={savingProd}
                onClick={handleConfirmProduction}
              >
                <i className="fa-solid fa-check-double"></i>
                {savingProd ? 'Guardando...' : 'Confirmar y Sumar a Producción Diaria'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

