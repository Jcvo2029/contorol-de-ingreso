"use client";
import React, { useState, useMemo, useEffect } from 'react';
import { addDoc, collection, deleteDoc, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import PaginationBar from './PaginationBar';
import { MarquillaSolicitudSiesa } from './types';

interface Props {
  solicitudes: MarquillaSolicitudSiesa[];
  userName: string;
}

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

export default function SolicitudesSiesaTab({ solicitudes, userName }: Props) {
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [estadoFilter, setEstadoFilter] = useState<'Todas' | 'Pendiente' | 'Creada'>('Todas');
  const [respFilter, setRespFilter] = useState('Todos');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);

  useEffect(() => {
    setPage(1);
  }, [search, estadoFilter, respFilter]);

  // New request form
  const [fechaSolicitud, setFechaSolicitud] = useState(todayStr());
  const [marquillaSolicitada, setMarquillaSolicitada] = useState('');
  const [responsable, setResponsable] = useState('COMPRAS-MILADYS YEE');
  const [observacion, setObservacion] = useState('');

  // Complete SIESA code modal
  const [editingItem, setEditingItem] = useState<MarquillaSolicitudSiesa | null>(null);
  const [codigoInput, setCodigoInput] = useState('');
  const [fechaCreacionInput, setFechaCreacionInput] = useState(todayStr());
  const [obsInput, setObsInput] = useState('');
  const [savingCode, setSavingCode] = useState(false);

  const responsablesUnicos = useMemo(() => {
    const set = new Set<string>(['COMPRAS-MILADYS YEE', 'SISTEMAS']);
    solicitudes.forEach((s) => {
      if (s.responsable) set.add(s.responsable);
    });
    return Array.from(set);
  }, [solicitudes]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    return solicitudes.filter((s) => {
      if (estadoFilter !== 'Todas' && s.estado !== estadoFilter) return false;
      if (respFilter !== 'Todos' && s.responsable !== respFilter) return false;
      if (!q) return true;
      return (
        (s.marquillaSolicitada || '').toLowerCase().includes(q) ||
        (s.codigoSiesa || '').toLowerCase().includes(q) ||
        (s.responsable || '').toLowerCase().includes(q) ||
        (s.observacion || '').toLowerCase().includes(q)
      );
    });
  }, [solicitudes, search, estadoFilter, respFilter]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!marquillaSolicitada.trim()) {
      alert('Describe la marquilla que necesitas crear en SIESA.');
      return;
    }
    setSaving(true);
    try {
      await addDoc(collection(db, 'marquillas_solicitudes_siesa'), {
        fechaSolicitud: fechaSolicitud || todayStr(),
        marquillaSolicitada: marquillaSolicitada.trim().toUpperCase(),
        fechaCreacion: '',
        codigoSiesa: '',
        responsable: responsable.trim() || 'COMPRAS-MILADYS YEE',
        observacion: observacion.trim(),
        estado: 'Pendiente',
        creadoPor: userName,
        createdAt: serverTimestamp(),
      });
      setMarquillaSolicitada('');
      setObservacion('');
      setShowForm(false);
    } catch (err: any) {
      alert('Error creando solicitud: ' + (err.message || 'Error'));
    } finally {
      setSaving(false);
    }
  };

  const openCodeModal = (item: MarquillaSolicitudSiesa) => {
    setEditingItem(item);
    setCodigoInput(item.codigoSiesa || '');
    setFechaCreacionInput(item.fechaCreacion || todayStr());
    setObsInput(item.observacion || '');
  };

  const handleSaveCode = async () => {
    if (!editingItem) return;
    const cleanCode = codigoInput.trim().toUpperCase();
    if (!cleanCode) {
      alert('Ingresa el nombre o código registrado en SIESA.');
      return;
    }

    // Warn if duplicate code already exists on another record
    const duplicate = solicitudes.find(
      (s) => s.id !== editingItem.id && s.codigoSiesa && s.codigoSiesa.trim().toUpperCase() === cleanCode
    );
    if (duplicate) {
      if (
        !confirm(
          `El código "${cleanCode}" ya está asignado a "${duplicate.marquillaSolicitada}". ¿Deseas guardarlo de todas formas?`
        )
      ) {
        return;
      }
    }

    setSavingCode(true);
    try {
      await updateDoc(doc(db, 'marquillas_solicitudes_siesa', editingItem.id), {
        codigoSiesa: cleanCode,
        fechaCreacion: fechaCreacionInput || todayStr(),
        observacion: obsInput.trim(),
        estado: 'Creada',
      });
      setEditingItem(null);
    } catch (err: any) {
      alert('Error actualizando código SIESA: ' + (err.message || 'Error'));
    } finally {
      setSavingCode(false);
    }
  };

  const handleDelete = async (item: MarquillaSolicitudSiesa) => {
    if (!confirm(`¿Eliminar la solicitud "${item.marquillaSolicitada}"?`)) return;
    try {
      await deleteDoc(doc(db, 'marquillas_solicitudes_siesa', item.id));
    } catch (err: any) {
      alert('Error eliminando solicitud: ' + (err.message || 'Error'));
    }
  };

  const handleExportCsv = () => {
    const headers = ['Fecha Solicitud', 'Marquilla Solicitada', 'Fecha Creación', 'Nombre / Código en SIESA', 'Responsable', 'Estado', 'Observación'];
    const rows = filtered.map((s) =>
      [s.fechaSolicitud, s.marquillaSolicitada, s.fechaCreacion, s.codigoSiesa, s.responsable, s.estado, s.observacion]
        .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
        .join(',')
    );
    const csv = '\uFEFF' + [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `solicitudes_siesa_marquillas_${todayStr()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const paginated = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page, pageSize]);

  return (
    <div className="mq-card">
      <div className="mq-card-header">
        <h3>
          <i className="fa-solid fa-database" style={{ color: '#209D88' }}></i>
          Solicitudes de Creación de Marquillas en SIESA
        </h3>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button type="button" className="mq-btn" onClick={handleExportCsv}>
            <i className="fa-solid fa-file-excel" style={{ color: '#059669' }}></i> Exportar CSV
          </button>
          <button type="button" className="mq-btn mq-btn-primary" onClick={() => setShowForm((v) => !v)}>
            <i className={`fa-solid ${showForm ? 'fa-xmark' : 'fa-plus'}`}></i>
            {showForm ? 'Cancelar' : 'Nueva Solicitud SIESA'}
          </button>
        </div>
      </div>

      {showForm && (
        <form onSubmit={handleCreate} className="mq-form-box">
          <div className="mq-form-grid">
            <div className="mq-field">
              <label>Fecha de Envío *</label>
              <input type="date" value={fechaSolicitud} onChange={(e) => setFechaSolicitud(e.target.value)} required />
            </div>
            <div className="mq-field" style={{ gridColumn: 'span 2' }}>
              <label>Marquilla Solicitada para Crear *</label>
              <input
                type="text"
                value={marquillaSolicitada}
                onChange={(e) => setMarquillaSolicitada(e.target.value)}
                placeholder="Ej: MARQUILLA HAMACA SINU 145*190 100% ALGODÓN"
                required
              />
            </div>
            <div className="mq-field">
              <label>Persona / Área a Cargo *</label>
              <select value={responsable} onChange={(e) => setResponsable(e.target.value)}>
                <option value="COMPRAS-MILADYS YEE">COMPRAS - MILADYS YEE</option>
                <option value="SISTEMAS">SISTEMAS</option>
              </select>
            </div>
          </div>
          <div className="mq-field" style={{ marginBottom: '12px' }}>
            <label>Observación (Opcional)</label>
            <input type="text" value={observacion} onChange={(e) => setObservacion(e.target.value)} placeholder="Detalles adicionales, composición o cliente..." />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <button type="button" className="mq-btn" onClick={() => setShowForm(false)}>Cancelar</button>
            <button type="submit" className="mq-btn mq-btn-success" disabled={saving}>
              <i className="fa-solid fa-paper-plane"></i> {saving ? 'Guardando...' : 'Enviar Solicitud'}
            </button>
          </div>
        </form>
      )}

      <div className="mq-toolbar">
        <div className="mq-search">
          <i className="fa-solid fa-magnifying-glass"></i>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por marquilla, código SIESA o responsable..."
          />
        </div>

        <div className="mq-pills">
          {(['Todas', 'Pendiente', 'Creada'] as const).map((st) => (
            <button
              key={st}
              type="button"
              className={`mq-pill ${estadoFilter === st ? 'active' : ''}`}
              onClick={() => setEstadoFilter(st)}
            >
              {st}
            </button>
          ))}
        </div>

        <select
          value={respFilter}
          onChange={(e) => setRespFilter(e.target.value)}
          style={{ padding: '7px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.84rem' }}
        >
          <option value="Todos">Todos los responsables</option>
          {responsablesUnicos.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
      </div>

      <div className="mq-table-wrap">
        <table className="mq-table">
          <thead>
            <tr>
              <th>Fecha Solicitud</th>
              <th>Marquilla Solicitada</th>
              <th>Fecha Creación</th>
              <th>Nombre / Código en SIESA</th>
              <th>Área / Responsable</th>
              <th>Estado</th>
              <th style={{ textAlign: 'center' }}>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {paginated.length > 0 ? (
              paginated.map((s) => (
                <tr key={s.id}>
                  <td style={{ fontWeight: 600 }}>{s.fechaSolicitud || '---'}</td>
                  <td>
                    <strong>{s.marquillaSolicitada}</strong>
                    {s.observacion && (
                      <div style={{ fontSize: '0.75rem', color: '#64748b', fontStyle: 'italic' }}>{s.observacion}</div>
                    )}
                  </td>
                  <td>{s.fechaCreacion || '---'}</td>
                  <td>
                    {s.codigoSiesa ? (
                      <code style={{ background: '#f1f5f9', padding: '3px 7px', borderRadius: '6px', fontWeight: 700, color: '#0f172a' }}>
                        {s.codigoSiesa}
                      </code>
                    ) : (
                      <span style={{ color: '#94a3b8', fontStyle: 'italic' }}>Sin asignar</span>
                    )}
                  </td>
                  <td style={{ fontSize: '0.82rem' }}>{s.responsable}</td>
                  <td>
                    <span className={`mq-badge ${s.estado === 'Creada' ? 'badge-cumplido' : 'badge-pendiente'}`}>
                      {s.estado}
                    </span>
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: '5px', justifyContent: 'center' }}>
                      <button
                        type="button"
                        className={`mq-btn mq-btn-sm ${s.estado === 'Pendiente' ? 'mq-btn-teal' : ''}`}
                        onClick={() => openCodeModal(s)}
                        title="Registrar o editar código SIESA"
                      >
                        <i className="fa-solid fa-pen-to-square"></i> {s.estado === 'Pendiente' ? 'Registrar Código' : 'Editar'}
                      </button>
                      <button
                        type="button"
                        className="mq-btn mq-btn-sm mq-btn-danger"
                        onClick={() => handleDelete(s)}
                      >
                        <i className="fa-solid fa-trash"></i>
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={7} style={{ textAlign: 'center', padding: '30px', color: '#64748b' }}>
                  No se encontraron solicitudes con esos criterios.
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
        itemLabel="solicitudes"
      />

      {/* Modal: Register / Edit SIESA Code */}
      {editingItem && (
        <div className="mq-modal-overlay">
          <div className="mq-modal-content" style={{ maxWidth: '520px' }}>
            <div className="mq-modal-header">
              <h3>Registrar Código en SIESA</h3>
              <button type="button" className="mq-btn mq-btn-sm" onClick={() => setEditingItem(null)}>✕</button>
            </div>
            <div style={{ background: '#f8fafc', padding: '10px 14px', borderRadius: '8px', marginBottom: '14px', fontSize: '0.86rem' }}>
              <strong>Marquilla:</strong> {editingItem.marquillaSolicitada}
            </div>
            <div className="mq-field" style={{ marginBottom: '12px' }}>
              <label>Nombre / Código Registrado en SIESA *</label>
              <input
                type="text"
                value={codigoInput}
                onChange={(e) => setCodigoInput(e.target.value.toUpperCase())}
                placeholder="Ej: MARQHSINU100%ALG145X190"
                autoFocus
              />
            </div>
            <div className="mq-field" style={{ marginBottom: '12px' }}>
              <label>Fecha de Creación en SIESA *</label>
              <input type="date" value={fechaCreacionInput} onChange={(e) => setFechaCreacionInput(e.target.value)} />
            </div>
            <div className="mq-field" style={{ marginBottom: '16px' }}>
              <label>Observación</label>
              <input type="text" value={obsInput} onChange={(e) => setObsInput(e.target.value)} placeholder="Opcional..." />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button type="button" className="mq-btn" onClick={() => setEditingItem(null)}>Cancelar</button>
              <button type="button" className="mq-btn mq-btn-success" disabled={savingCode} onClick={handleSaveCode}>
                <i className="fa-solid fa-check"></i> {savingCode ? 'Guardando...' : 'Guardar Código'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

