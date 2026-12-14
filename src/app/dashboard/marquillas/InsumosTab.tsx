"use client";
import React, { useState, useMemo, useEffect } from 'react';
import { addDoc, collection, deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import PaginationBar from './PaginationBar';
import { MarquillaInsumo, MarquillaInsumoMovimiento } from './types';
import { cleanNoteText, formatDateCO, getLocalTodayStr } from './utils';

interface Props {
  insumos: MarquillaInsumo[];
  movimientos: MarquillaInsumoMovimiento[];
  userName: string;
}

export default function InsumosTab({ insumos, movimientos, userName }: Props) {
  const [showMoveForm, setShowMoveForm] = useState(false);
  const [showNewInsumoForm, setShowNewInsumoForm] = useState(false);
  const [saving, setSaving] = useState(false);

  // Movement form state
  const [selectedInsumoId, setSelectedInsumoId] = useState('');
  const [tipo, setTipo] = useState<'Consumo' | 'Ingreso'>('Consumo');
  const [fecha, setFecha] = useState(getLocalTodayStr());
  const [cantidad, setCantidad] = useState('');
  const [destino, setDestino] = useState<'Producción Interna' | 'Maquila' | 'Ingreso Almacén'>('Producción Interna');
  const [observacion, setObservacion] = useState('');

  // New insumo form state
  const [newNombre, setNewNombre] = useState('');
  const [newMedida, setNewMedida] = useState('');
  const [newUnidad, setNewUnidad] = useState('Rollo');
  const [newSaldo, setNewSaldo] = useState('0');
  const [newMin, setNewMin] = useState('10');

  // Filters & pagination for Kardex history
  const [filterInsumo, setFilterInsumo] = useState('Todos');
  const [filterTipo, setFilterTipo] = useState<'Todos' | 'Ingreso' | 'Consumo'>('Todos');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);

  useEffect(() => {
    setPage(1);
  }, [filterInsumo, filterTipo]);

  const filteredMovs = useMemo(() => {
    return movimientos.filter((m) => {
      if (filterInsumo !== 'Todos' && m.insumoId !== filterInsumo) return false;
      if (filterTipo !== 'Todos' && m.tipo !== filterTipo) return false;
      return true;
    });
  }, [movimientos, filterInsumo, filterTipo]);

  const paginatedMovs = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredMovs.slice(start, start + pageSize);
  }, [filteredMovs, page, pageSize]);

  const handleSaveMovimiento = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetId = selectedInsumoId || insumos[0]?.id;
    const ins = insumos.find((i) => i.id === targetId);
    const qty = Number(cantidad);
    if (!ins || !qty || qty <= 0) {
      alert('Selecciona un insumo e ingresa una cantidad mayor a 0.');
      return;
    }

    const saldoAnterior = Number(ins.saldoActual) || 0;
    const saldoFinal = tipo === 'Ingreso' ? saldoAnterior + qty : Math.max(0, saldoAnterior - qty);

    if (tipo === 'Consumo' && qty > saldoAnterior) {
      if (!confirm(`El consumo (${qty}) supera el saldo actual (${saldoAnterior}). ¿Registrar dejando saldo en 0?`)) {
        return;
      }
    }

    setSaving(true);
    try {
      await updateDoc(doc(db, 'marquillas_insumos', ins.id), {
        saldoActual: saldoFinal,
        ultimaFecha: fecha || getLocalTodayStr(),
        updatedAt: serverTimestamp(),
      });

      await addDoc(collection(db, 'marquillas_insumos_movimientos'), {
        insumoId: ins.id,
        insumoNombre: ins.nombre,
        insumoMedida: ins.medida,
        fecha: fecha || getLocalTodayStr(),
        tipo,
        cantidad: qty,
        saldoAnterior,
        saldoFinal,
        destino: tipo === 'Ingreso' ? 'Ingreso Almacén' : destino,
        observacion: cleanNoteText(observacion),
        registradoPor: userName,
        createdAt: serverTimestamp(),
      });

      setCantidad('');
      setObservacion('');
      setShowMoveForm(false);
    } catch (err: any) {
      alert('Error registrando movimiento: ' + (err.message || 'Error'));
    } finally {
      setSaving(false);
    }
  };

  const handleCreateInsumo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNombre.trim()) {
      alert('El nombre del insumo es obligatorio.');
      return;
    }
    setSaving(true);
    try {
      const slug = newNombre
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');
      const docId = `${slug}-${Date.now().toString(36)}`;
      await setDoc(doc(db, 'marquillas_insumos', docId), {
        nombre: newNombre.trim(),
        medida: newMedida.trim(),
        unidad: newUnidad.trim() || 'Rollo',
        saldoActual: Number(newSaldo) || 0,
        stockMinimo: Number(newMin) || 0,
        ultimaFecha: getLocalTodayStr(),
        observacion: 'Insumo creado manualmente',
        updatedAt: serverTimestamp(),
      });
      setNewNombre('');
      setNewMedida('');
      setNewSaldo('0');
      setNewMin('10');
      setShowNewInsumoForm(false);
    } catch (err: any) {
      alert('Error creando insumo: ' + (err.message || 'Error'));
    } finally {
      setSaving(false);
    }
  };

  const handleEditStockMin = async (ins: MarquillaInsumo) => {
    const val = prompt(`Nuevo stock mínimo para "${ins.nombre}" (${ins.medida}):`, String(ins.stockMinimo));
    if (val === null) return;
    const n = Number(val);
    if (!Number.isFinite(n) || n < 0) {
      alert('Ingresa un número válido.');
      return;
    }
    try {
      await updateDoc(doc(db, 'marquillas_insumos', ins.id), {
        stockMinimo: n,
        updatedAt: serverTimestamp(),
      });
    } catch (err: any) {
      alert('Error actualizando stock mínimo: ' + (err.message || 'Error'));
    }
  };

  const handleAdjustSaldo = async (ins: MarquillaInsumo) => {
    const val = prompt(`Ajustar saldo físico real para "${ins.nombre}" (Actual: ${ins.saldoActual}):`, String(ins.saldoActual));
    if (val === null) return;
    const n = Number(val);
    if (!Number.isFinite(n) || n < 0) {
      alert('Ingresa un número válido.');
      return;
    }
    try {
      await updateDoc(doc(db, 'marquillas_insumos', ins.id), {
        saldoActual: n,
        ultimaFecha: getLocalTodayStr(),
        updatedAt: serverTimestamp(),
      });
    } catch (err: any) {
      alert('Error ajustando saldo: ' + (err.message || 'Error'));
    }
  };

  const handleDeleteMovement = async (mov: MarquillaInsumoMovimiento) => {
    if (!confirm(`¿Eliminar este registro del historial (${mov.tipo} de ${mov.cantidad} ${mov.insumoNombre})? Nota: el saldo actual del insumo no se revierte automáticamente.`)) {
      return;
    }
    try {
      await deleteDoc(doc(db, 'marquillas_insumos_movimientos', mov.id));
    } catch (err: any) {
      alert('Error eliminando movimiento: ' + (err.message || 'Error'));
    }
  };

  const handleExportCsv = () => {
    const headers = ['Fecha', 'Insumo', 'Medida', 'Tipo', 'Saldo Anterior', 'Cantidad', 'Saldo Final', 'Destino', 'Observación', 'Usuario'];
    const rows = filteredMovs.map((m) =>
      [m.fecha, m.insumoNombre, m.insumoMedida, m.tipo, m.saldoAnterior, m.cantidad, m.saldoFinal, m.destino, m.observacion || '', m.registradoPor || '']
        .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
        .join(',')
    );
    const csv = '\uFEFF' + [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kardex_insumos_marquillas_${getLocalTodayStr()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {/* Stock Cards */}
      <div className="mq-card">
        <div className="mq-card-header">
          <h3>
            <i className="fa-solid fa-boxes-stacked" style={{ color: '#209D88' }}></i>
            Inventario Actual de Insumos de Marquillas
          </h3>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="mq-btn"
              onClick={() => {
                setShowNewInsumoForm(true);
                setShowMoveForm(false);
              }}
            >
              <i className="fa-solid fa-box-open"></i> + Nuevo Insumo
            </button>
            <button
              type="button"
              className="mq-btn mq-btn-primary"
              onClick={() => {
                if (!selectedInsumoId && insumos[0]) setSelectedInsumoId(insumos[0].id);
                setShowMoveForm(true);
                setShowNewInsumoForm(false);
              }}
            >
              <i className="fa-solid fa-right-left"></i>
              Registrar Ingreso / Consumo
            </button>
          </div>
        </div>

        {/* Inventory Cards */}
        <div className="insumos-stock-grid">
          {insumos.map((ins) => {
            const isLow = (Number(ins.saldoActual) || 0) <= (Number(ins.stockMinimo) || 0);
            return (
              <div key={ins.id} className={`insumo-stock-card ${isLow ? 'low-stock' : ''}`}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                  <div>
                    <div style={{ fontWeight: 800, fontSize: '1.02rem', color: '#0f172a' }}>{ins.nombre}</div>
                    <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                      Medida: <strong>{ins.medida || 'N/A'}</strong> • Unidad: {ins.unidad || 'Rollo'}
                    </div>
                  </div>
                  {isLow ? (
                    <span className="mq-badge badge-prioridad">
                      <i className="fa-solid fa-triangle-exclamation"></i> Stock Bajo
                    </span>
                  ) : (
                    <span className="mq-badge badge-cumplido">
                      <i className="fa-solid fa-check"></i> Óptimo
                    </span>
                  )}
                </div>

                <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginTop: '4px' }}>
                  <div>
                    <span style={{ fontSize: '0.74rem', color: '#64748b', textTransform: 'uppercase', fontWeight: 700 }}>
                      Saldo Disponible
                    </span>
                    <div style={{ fontSize: '2rem', fontWeight: 800, color: isLow ? '#dc2626' : '#0f766e', lineHeight: 1.1 }}>
                      {ins.saldoActual}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <span style={{ fontSize: '0.74rem', color: '#64748b', textTransform: 'uppercase', fontWeight: 700 }}>
                      Stock Mínimo
                    </span>
                    <div style={{ fontSize: '1.25rem', fontWeight: 700, color: '#334155' }}>
                      {ins.stockMinimo}
                    </div>
                  </div>
                </div>

                <div style={{ fontSize: '0.75rem', color: '#475569' }}>
                  Último movimiento: {ins.ultimaFecha ? formatDateCO(ins.ultimaFecha) : '---'}
                </div>

                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', paddingTop: '6px', borderTop: '1px solid #e2e8f0' }}>
                  <button
                    type="button"
                    className="mq-btn mq-btn-sm mq-btn-teal"
                    onClick={() => {
                      setSelectedInsumoId(ins.id);
                      setTipo('Consumo');
                      setDestino('Producción Interna');
                      setShowMoveForm(true);
                      setShowNewInsumoForm(false);
                    }}
                  >
                    <i className="fa-solid fa-minus"></i> Consumo
                  </button>
                  <button
                    type="button"
                    className="mq-btn mq-btn-sm mq-btn-success"
                    onClick={() => {
                      setSelectedInsumoId(ins.id);
                      setTipo('Ingreso');
                      setDestino('Ingreso Almacén');
                      setShowMoveForm(true);
                      setShowNewInsumoForm(false);
                    }}
                  >
                    <i className="fa-solid fa-plus"></i> Ingreso
                  </button>
                  <button type="button" className="mq-btn mq-btn-sm" onClick={() => handleEditStockMin(ins)}>
                    Mínimo
                  </button>
                  <button type="button" className="mq-btn mq-btn-sm" onClick={() => handleAdjustSaldo(ins)}>
                    Ajustar
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* New Insumo Modal */}
        {showNewInsumoForm && (
          <div className="mq-modal-overlay" onClick={() => !saving && setShowNewInsumoForm(false)}>
            <div className="mq-modal-content" style={{ maxWidth: '540px' }} onClick={(e) => e.stopPropagation()}>
              <div className="mq-modal-header">
                <h3>
                  <i className="fa-solid fa-box-open" style={{ color: '#0f766e', marginRight: '8px' }}></i>
                  Agregar Nuevo Insumo de Marquillas
                </h3>
                <button
                  type="button"
                  className="mq-btn mq-btn-sm"
                  onClick={() => setShowNewInsumoForm(false)}
                  disabled={saving}
                >
                  <i className="fa-solid fa-xmark"></i>
                </button>
              </div>
              <form onSubmit={handleCreateInsumo}>
                <div className="mq-form-grid">
                  <div className="mq-field">
                    <label>Nombre del Insumo *</label>
                    <input type="text" value={newNombre} onChange={(e) => setNewNombre(e.target.value)} placeholder="Ej: Satin Negro" required />
                  </div>
                  <div className="mq-field">
                    <label>Medida</label>
                    <input type="text" value={newMedida} onChange={(e) => setNewMedida(e.target.value)} placeholder="Ej: 30MMx200M" />
                  </div>
                  <div className="mq-field">
                    <label>Unidad</label>
                    <input type="text" value={newUnidad} onChange={(e) => setNewUnidad(e.target.value)} placeholder="Rollo" />
                  </div>
                  <div className="mq-field">
                    <label>Saldo Inicial</label>
                    <input type="number" min="0" value={newSaldo} onChange={(e) => setNewSaldo(e.target.value)} />
                  </div>
                  <div className="mq-field">
                    <label>Stock Mínimo</label>
                    <input type="number" min="0" value={newMin} onChange={(e) => setNewMin(e.target.value)} />
                  </div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', paddingTop: '12px', borderTop: '1px solid #e2e8f0' }}>
                  <button type="button" className="mq-btn" onClick={() => setShowNewInsumoForm(false)} disabled={saving}>Cancelar</button>
                  <button type="submit" className="mq-btn mq-btn-success" disabled={saving}>
                    <i className="fa-solid fa-check"></i> {saving ? 'Guardando...' : 'Crear Insumo'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Register Movement Modal */}
        {showMoveForm && (
          <div className="mq-modal-overlay" onClick={() => !saving && setShowMoveForm(false)}>
            <div className="mq-modal-content" style={{ maxWidth: '560px' }} onClick={(e) => e.stopPropagation()}>
              <div className="mq-modal-header">
                <h3>
                  <i className="fa-solid fa-right-left" style={{ color: '#0f766e', marginRight: '8px' }}></i>
                  {tipo === 'Ingreso' ? 'Registrar Ingreso de Insumo' : 'Registrar Consumo Diario'}
                </h3>
                <button
                  type="button"
                  className="mq-btn mq-btn-sm"
                  onClick={() => setShowMoveForm(false)}
                  disabled={saving}
                >
                  <i className="fa-solid fa-xmark"></i>
                </button>
              </div>
              <form onSubmit={handleSaveMovimiento}>
                <div className="mq-form-grid">
                  <div className="mq-field">
                    <label>Insumo *</label>
                    <select
                      value={selectedInsumoId || insumos[0]?.id || ''}
                      onChange={(e) => setSelectedInsumoId(e.target.value)}
                    >
                      {insumos.map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.nombre} ({i.medida}) — Saldo: {i.saldoActual}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="mq-field">
                    <label>Tipo de Movimiento *</label>
                    <select
                      value={tipo}
                      onChange={(e) => {
                        const next = e.target.value as 'Ingreso' | 'Consumo';
                        setTipo(next);
                        setDestino(next === 'Ingreso' ? 'Ingreso Almacén' : 'Producción Interna');
                      }}
                    >
                      <option value="Consumo">Consumo Diario (-)</option>
                      <option value="Ingreso">Ingreso de Insumo (+)</option>
                    </select>
                  </div>
                  <div className="mq-field">
                    <label>Fecha *</label>
                    <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} required />
                  </div>
                  <div className="mq-field">
                    <label>Cantidad *</label>
                    <input type="number" min="1" value={cantidad} onChange={(e) => setCantidad(e.target.value)} placeholder="Ej: 8" required />
                  </div>
                  {tipo === 'Consumo' && (
                    <div className="mq-field">
                      <label>Destino</label>
                      <select value={destino} onChange={(e) => setDestino(e.target.value as any)}>
                        <option value="Producción Interna">Producción Interna</option>
                        <option value="Maquila">Maquila</option>
                      </select>
                    </div>
                  )}
                  <div className="mq-field">
                    <label>Observación (Opcional)</label>
                    <input type="text" value={observacion} onChange={(e) => setObservacion(e.target.value)} placeholder="Ej: 6 para maquila..." />
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', paddingTop: '12px', borderTop: '1px solid #e2e8f0' }}>
                  <button type="button" className="mq-btn" onClick={() => setShowMoveForm(false)} disabled={saving}>Cancelar</button>
                  <button type="submit" className="mq-btn mq-btn-success" disabled={saving}>
                    <i className="fa-solid fa-check"></i> {saving ? 'Guardando...' : 'Guardar Movimiento'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>

      {/* Kardex History Table */}
      <div className="mq-card">
        <div className="mq-card-header">
          <h3>
            <i className="fa-solid fa-clock-rotate-left" style={{ color: '#209D88' }}></i>
            Historial Kardex de Movimientos
          </h3>
          <button type="button" className="mq-btn" onClick={handleExportCsv}>
            <i className="fa-solid fa-file-excel" style={{ color: '#059669' }}></i> Exportar Kardex CSV
          </button>
        </div>

        <div className="mq-toolbar">
          <div className="mq-pills">
            <button
              type="button"
              className={`mq-pill ${filterInsumo === 'Todos' ? 'active' : ''}`}
              onClick={() => setFilterInsumo('Todos')}
            >
              Todos los Insumos
            </button>
            {insumos.map((i) => (
              <button
                key={i.id}
                type="button"
                className={`mq-pill ${filterInsumo === i.id ? 'active' : ''}`}
                onClick={() => setFilterInsumo(i.id)}
              >
                {i.nombre}
              </button>
            ))}
          </div>

          <div className="mq-pills">
            {(['Todos', 'Consumo', 'Ingreso'] as const).map((t) => (
              <button
                key={t}
                type="button"
                className={`mq-pill ${filterTipo === t ? 'active' : ''}`}
                onClick={() => setFilterTipo(t)}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <div className="mq-table-wrap">
          <table className="mq-table">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Insumo</th>
                <th>Tipo</th>
                <th style={{ textAlign: 'right' }}>Saldo Ant.</th>
                <th style={{ textAlign: 'right' }}>Cantidad</th>
                <th style={{ textAlign: 'right' }}>Saldo Final</th>
                <th>Destino / Nota</th>
                <th style={{ textAlign: 'center' }}>Acción</th>
              </tr>
            </thead>
            <tbody>
              {paginatedMovs.length > 0 ? (
                paginatedMovs.map((m) => (
                  <tr key={m.id}>
                    <td style={{ fontWeight: 600 }}>{formatDateCO(m.fecha)}</td>
                    <td>
                      <strong>{m.insumoNombre}</strong>
                      <div style={{ fontSize: '0.75rem', color: '#475569' }}>{m.insumoMedida}</div>
                    </td>
                    <td>
                      <span className={`mq-badge ${m.tipo === 'Ingreso' ? 'badge-cumplido' : 'badge-pendiente'}`}>
                        {m.tipo === 'Ingreso' ? '+ Ingreso' : '− Consumo'}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>{m.saldoAnterior}</td>
                    <td style={{ textAlign: 'right', fontWeight: 700, color: m.tipo === 'Ingreso' ? '#059669' : '#b45309' }}>
                      {m.tipo === 'Ingreso' ? `+${m.cantidad}` : `-${m.cantidad}`}
                    </td>
                    <td style={{ textAlign: 'right', fontWeight: 800 }}>{m.saldoFinal}</td>
                    <td>
                      <div>{m.destino}</div>
                      {m.observacion && (
                        <div style={{ fontSize: '0.75rem', color: '#64748b', fontStyle: 'italic' }}>{m.observacion}</div>
                      )}
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <button
                        type="button"
                        className="mq-btn mq-btn-sm mq-btn-danger"
                        onClick={() => handleDeleteMovement(m)}
                      >
                        <i className="fa-solid fa-trash"></i>
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', padding: '28px', color: '#64748b' }}>
                    Aún no hay movimientos registrados en el Kardex. Los saldos iniciales de Noviembre ya están cargados arriba.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <PaginationBar
          totalItems={filteredMovs.length}
          currentPage={page}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
          itemLabel="movimientos"
        />
      </div>
    </div>
  );
}

