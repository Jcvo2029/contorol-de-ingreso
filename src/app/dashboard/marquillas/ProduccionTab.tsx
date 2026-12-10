"use client";
import React, { useState, useMemo, useEffect } from 'react';
import { addDoc, collection, deleteDoc, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import PaginationBar from './PaginationBar';
import { DestinoEntrega, MarquillaArea, MarquillaPresentacion, MarquillaProduccion, MarquillaReferencia } from './types';

interface Props {
  produccion: MarquillaProduccion[];
  referencias: MarquillaReferencia[];
  userName: string;
}

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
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

export default function ProduccionTab({ produccion, referencias, userName }: Props) {
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);

  // Filters & pagination (by day groups)
  const [monthFilter, setMonthFilter] = useState(todayStr().slice(0, 7)); // YYYY-MM or ''
  const [areaFilter, setAreaFilter] = useState<'Todas' | MarquillaArea>('Todas');
  const [entregaFilter, setEntregaFilter] = useState<'Todas' | DestinoEntrega>('Todas');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(5);

  useEffect(() => {
    setPage(1);
  }, [monthFilter, areaFilter, entregaFilter, search]);

  // Direct production form
  const [fecha, setFecha] = useState(todayStr());
  const [area, setArea] = useState<MarquillaArea>('Toalla');
  const [pedido, setPedido] = useState('LINEA');
  const [marquilla, setMarquilla] = useState('');
  const [medida, setMedida] = useState('');
  const [lote, setLote] = useState('');
  const [cantidad, setCantidad] = useState('');
  const [presentacion, setPresentacion] = useState<MarquillaPresentacion>('Cortadas');
  const [destinoEntrega, setDestinoEntrega] = useState<DestinoEntrega>('Pendiente');
  const [observacion, setObservacion] = useState('');

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    return produccion.filter((p) => {
      if (monthFilter && !(p.fecha || '').startsWith(monthFilter)) return false;
      if (areaFilter !== 'Todas' && p.area !== areaFilter) return false;
      if (entregaFilter !== 'Todas' && resolveEntrega(p).destino !== entregaFilter) return false;
      if (!q) return true;
      return (
        (p.marquilla || '').toLowerCase().includes(q) ||
        (p.medida || '').toLowerCase().includes(q) ||
        (p.lote || '').toLowerCase().includes(q) ||
        (p.pedido || '').toLowerCase().includes(q) ||
        (p.observacion || '').toLowerCase().includes(q)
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

  const handleCreateDirect = async (e: React.FormEvent) => {
    e.preventDefault();
    const qty = Number(cantidad);
    if (!marquilla.trim() || !qty || qty <= 0) {
      alert('Ingresa la marquilla y una cantidad válida.');
      return;
    }

    setSaving(true);
    try {
      const clickDay = todayStr();
      const isAlmacen = destinoEntrega === 'Almacén';
      const isDelivered = destinoEntrega !== 'Pendiente';
      await addDoc(collection(db, 'marquillas_produccion'), {
        fecha: fecha || clickDay,
        area,
        pedido: pedido.trim() || 'LINEA',
        marquilla: marquilla.trim().toUpperCase(),
        medida: medida.trim(),
        lote: lote.trim(),
        cantidad: qty,
        presentacion,
        destinoEntrega,
        fechaEntrega: isDelivered ? clickDay : '',
        entregadoAlmacen: isAlmacen,
        fechaEntregaAlmacen: isAlmacen ? clickDay : '',
        observacion: observacion.trim(),
        registradoPor: userName,
        createdAt: serverTimestamp(),
      });
      setMarquilla('');
      setMedida('');
      setLote('');
      setCantidad('');
      setObservacion('');
      setDestinoEntrega('Pendiente');
      setShowForm(false);
    } catch (err: any) {
      alert('Error registrando producción: ' + (err.message || 'Error'));
    } finally {
      setSaving(false);
    }
  };

  const handleMarkEntrega = async (item: MarquillaProduccion, destino: DestinoEntrega) => {
    const clickDay = todayStr(); // Captura siempre el día exacto en que se hace clic
    try {
      if (destino === 'Pendiente') {
        await updateDoc(doc(db, 'marquillas_produccion', item.id), {
          destinoEntrega: 'Pendiente',
          fechaEntrega: '',
          entregadoAlmacen: false,
          fechaEntregaAlmacen: '',
        });
      } else if (destino === 'Almacén') {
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

  const handleDelete = async (item: MarquillaProduccion) => {
    if (!confirm(`¿Eliminar este registro de producción (${item.cantidad} uds de ${item.marquilla})?`)) return;
    try {
      await deleteDoc(doc(db, 'marquillas_produccion', item.id));
    } catch (err: any) {
      alert('Error eliminando registro: ' + (err.message || 'Error'));
    }
  };

  const handleExportCsv = () => {
    const headers = ['Fecha Producción', 'Área', 'Pedido', 'Marquilla', 'Medida', 'Lote', 'Presentación', 'Cantidad', 'Destino Entrega', 'Fecha Entrega', 'Observación'];
    const rows = filtered.map((p) => {
      const ent = resolveEntrega(p);
      return [
        p.fecha, p.area, p.pedido, p.marquilla, p.medida, p.lote,
        p.presentacion, p.cantidad,
        ent.destino === 'Producción' ? 'Directo a Producción' : ent.destino,
        ent.fecha, p.observacion || '',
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

  return (
    <div className="mq-card">
      <div className="mq-card-header">
        <h3>
          <i className="fa-solid fa-chart-column" style={{ color: '#209D88' }}></i>
          Relación Diaria de Producción de Marquillas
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
            {showForm ? 'Cancelar' : 'Registrar Producción Directa'}
          </button>
        </div>
      </div>

      {showForm && (
        <form onSubmit={handleCreateDirect} className="mq-form-box">
          <div className="mq-form-grid">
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
              <label>Pedido</label>
              <input type="text" value={pedido} onChange={(e) => setPedido(e.target.value)} placeholder="LINEA / N°" />
            </div>
            <div className="mq-field">
              <label>Marquilla / Referencia *</label>
              <input
                type="text"
                list="catalogo-referencias-prod"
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
                required
                placeholder="Ej: ANDU, TELARY..."
              />
              <datalist id="catalogo-referencias-prod">
                {referencias.map((r) => (
                  <option key={r.id} value={`${r.referencia}${r.medida ? ` (${r.medida})` : ''}`} />
                ))}
              </datalist>
            </div>
            <div className="mq-field">
              <label>Medida</label>
              <input type="text" value={medida} onChange={(e) => setMedida(e.target.value)} placeholder="Ej: 35*60" />
            </div>
            <div className="mq-field">
              <label>Lote</label>
              <input type="text" value={lote} onChange={(e) => setLote(e.target.value)} placeholder="Opcional" />
            </div>
            <div className="mq-field">
              <label>Cantidad Producida *</label>
              <input type="number" min="1" value={cantidad} onChange={(e) => setCantidad(e.target.value)} required />
            </div>
            <div className="mq-field">
              <label>Presentación</label>
              <select value={presentacion} onChange={(e) => setPresentacion(e.target.value as MarquillaPresentacion)}>
                <option value="Cortadas">Cortadas</option>
                <option value="Rollo">Rollo</option>
                <option value="Mixto">Mixto</option>
              </select>
            </div>
          </div>

          <div className="mq-field" style={{ marginBottom: '12px' }}>
            <label>Observación</label>
            <input type="text" value={observacion} onChange={(e) => setObservacion(e.target.value)} placeholder="Nota de entrega..." />
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '12px' }}>
            <div className="mq-field" style={{ minWidth: '280px', flex: 1 }}>
              <label>Estado de Entrega</label>
              <select value={destinoEntrega} onChange={(e) => setDestinoEntrega(e.target.value as DestinoEntrega)}>
                <option value="Pendiente">Pendiente por entregar (marcar luego el día real)</option>
                <option value="Almacén">Entregado a Almacén hoy ({todayStr()})</option>
                <option value="Producción">Entregado directo a Producción hoy ({todayStr()})</option>
              </select>
            </div>
            <button type="submit" className="mq-btn mq-btn-success" disabled={saving}>
              <i className="fa-solid fa-check"></i> {saving ? 'Guardando...' : 'Guardar Registro'}
            </button>
          </div>
        </form>
      )}

      {/* Toolbar */}
      <div className="mq-toolbar">
        <div className="mq-search">
          <i className="fa-solid fa-magnifying-glass"></i>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar marquilla, medida, lote o nota..."
          />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <label style={{ fontSize: '0.82rem', fontWeight: 600, color: '#475569' }}>Mes:</label>
          <input
            type="month"
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            style={{ padding: '7px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
          />
          {monthFilter && (
            <button type="button" className="mq-btn mq-btn-sm" onClick={() => setMonthFilter('')}>
              Ver Todos
            </button>
          )}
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
              {ent === 'Todas' ? 'Entrega: Todas' : ent === 'Producción' ? 'Directo Producción' : ent}
            </button>
          ))}
        </div>
      </div>

      {/* Totals Banner */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
          gap: '12px',
          marginBottom: '18px',
        }}
      >
        <div style={{ background: '#0f172a', color: 'white', borderRadius: '10px', padding: '12px 16px' }}>
          <div style={{ fontSize: '0.72rem', opacity: 0.75, textTransform: 'uppercase' }}>
            Total {monthFilter || 'Histórico'}
          </div>
          <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#CFE114' }}>
            {totals.total.toLocaleString('es-CO')} uds
          </div>
        </div>
        <div style={{ background: '#eff6ff', borderRadius: '10px', padding: '12px 16px' }}>
          <div style={{ fontSize: '0.72rem', color: '#1d4ed8', fontWeight: 700, textTransform: 'uppercase' }}>Toalla</div>
          <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#1e3a8a' }}>
            {totals.toalla.toLocaleString('es-CO')}
          </div>
        </div>
        <div style={{ background: '#fdf2f8', borderRadius: '10px', padding: '12px 16px' }}>
          <div style={{ fontSize: '0.72rem', color: '#be185d', fontWeight: 700, textTransform: 'uppercase' }}>Hamaca</div>
          <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#831843' }}>
            {totals.hamaca.toLocaleString('es-CO')}
          </div>
        </div>
        <div style={{ background: '#f5f3ff', borderRadius: '10px', padding: '12px 16px' }}>
          <div style={{ fontSize: '0.72rem', color: '#6d28d9', fontWeight: 700, textTransform: 'uppercase' }}>Maquila / Otras</div>
          <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#4c1d95' }}>
            {totals.maquila.toLocaleString('es-CO')}
          </div>
        </div>
      </div>

      {/* Grouped Daily Production Tables */}
      {paginatedDays.length > 0 ? (
        paginatedDays.map(([dateKey, items]) => {
          const dayTotal = items.reduce((s, it) => s + (Number(it.cantidad) || 0), 0);
          return (
            <div className="prod-day-group" key={dateKey}>
              <div className="prod-day-header">
                <span>
                  <i className="fa-regular fa-calendar" style={{ marginRight: '7px', color: '#0f766e' }}></i>
                  {dateKey}
                </span>
                <span style={{ color: '#0f766e' }}>
                  Subtotal del día: {dayTotal.toLocaleString('es-CO')} marquillas ({items.length}{' '}
                  {items.length === 1 ? 'ítem' : 'ítems'})
                </span>
              </div>
              <div className="mq-table-wrap">
                <table className="mq-table">
                  <thead>
                    <tr>
                      <th>Área</th>
                      <th>Marquilla / Referencia</th>
                      <th>Medida / Lote</th>
                      <th>Presentación</th>
                      <th style={{ textAlign: 'right' }}>Cantidad</th>
                      <th>Entrega</th>
                      <th style={{ textAlign: 'center' }}>Acción</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((p) => {
                      const entrega = resolveEntrega(p);
                      return (
                      <tr key={p.id}>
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
                          <strong>{p.marquilla}</strong>
                          {p.observacion && (
                            <div style={{ fontSize: '0.76rem', color: '#64748b', fontStyle: 'italic' }}>
                              {p.observacion}
                            </div>
                          )}
                        </td>
                        <td>
                          {p.medida || '---'}
                          {p.lote && <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Lote: {p.lote}</div>}
                        </td>
                        <td>{p.presentacion}</td>
                        <td style={{ textAlign: 'right', fontWeight: 800 }}>
                          {(p.cantidad || 0).toLocaleString('es-CO')}
                        </td>
                        <td>
                          {entrega.destino === 'Pendiente' ? (
                            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                              <button
                                type="button"
                                className="mq-btn mq-btn-sm mq-btn-success"
                                onClick={() => handleMarkEntrega(p, 'Almacén')}
                                title={`Marcar entregado a Almacén hoy (${todayStr()})`}
                              >
                                <i className="fa-solid fa-warehouse"></i> Entregar a Almacén
                              </button>
                              <button
                                type="button"
                                className="mq-btn mq-btn-sm mq-btn-indigo"
                                onClick={() => handleMarkEntrega(p, 'Producción')}
                                title={`Marcar entregado directo a Producción hoy (${todayStr()})`}
                              >
                                <i className="fa-solid fa-industry"></i> Directo a Producción
                              </button>
                            </div>
                          ) : (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                              <span
                                className={`mq-badge ${
                                  entrega.destino === 'Almacén' ? 'badge-cumplido' : 'badge-toalla'
                                }`}
                                style={{ padding: '5px 10px', fontSize: '0.78rem' }}
                              >
                                <i className={`fa-solid ${entrega.destino === 'Almacén' ? 'fa-warehouse' : 'fa-industry'}`}></i>{' '}
                                {entrega.destino === 'Almacén' ? 'Almacén' : 'Directo a Producción'}
                                {entrega.fecha ? ` (${entrega.fecha})` : ''}
                              </span>
                              <button
                                type="button"
                                className="mq-btn mq-btn-sm"
                                onClick={() => handleMarkEntrega(p, 'Pendiente')}
                                title="Deshacer entrega (volver a pendiente)"
                                style={{ padding: '4px 7px' }}
                              >
                                <i className="fa-solid fa-rotate-left"></i>
                              </button>
                            </div>
                          )}
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <button
                            type="button"
                            className="mq-btn mq-btn-sm mq-btn-danger"
                            onClick={() => handleDelete(p)}
                            title="Eliminar registro"
                          >
                            <i className="fa-solid fa-trash"></i>
                          </button>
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
        <div style={{ textAlign: 'center', padding: '40px 20px', color: '#64748b' }}>
          No hay registros de producción para el período seleccionado. Al producir una requisición en la pestaña{' '}
          <strong>Requisiciones</strong>, se agregará aquí automáticamente.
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
    </div>
  );
}

