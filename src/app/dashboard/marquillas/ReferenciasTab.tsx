"use client";
import React, { useState, useMemo, useEffect } from 'react';
import { addDoc, collection, deleteDoc, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import PaginationBar from './PaginationBar';
import { MarquillaArea, MarquillaPresentacion, MarquillaReferencia } from './types';

interface Props {
  referencias: MarquillaReferencia[];
  userName: string;
}

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export default function ReferenciasTab({ referencias, userName }: Props) {
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingItem, setEditingItem] = useState<MarquillaReferencia | null>(null);

  // Filters & pagination
  const [search, setSearch] = useState('');
  const [areaFilter, setAreaFilter] = useState<'Todas' | MarquillaArea>('Todas');
  const [siesaFilter, setSiesaFilter] = useState<'Todas' | 'ConSiesa' | 'SinSiesa'>('Todas');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);

  // Form state
  const [referencia, setReferencia] = useState('');
  const [area, setArea] = useState<MarquillaArea>('Toalla');
  const [medida, setMedida] = useState('');
  const [presentacion, setPresentacion] = useState<MarquillaPresentacion>('Cortadas');
  const [codigoSiesa, setCodigoSiesa] = useState('');
  const [composicion, setComposicion] = useState('');
  const [observacion, setObservacion] = useState('');

  useEffect(() => {
    setPage(1);
  }, [search, areaFilter, siesaFilter]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    return referencias.filter((r) => {
      if (areaFilter !== 'Todas' && r.area !== areaFilter) return false;
      if (siesaFilter === 'ConSiesa' && !r.codigoSiesa) return false;
      if (siesaFilter === 'SinSiesa' && r.codigoSiesa) return false;
      if (!q) return true;
      return (
        (r.referencia || '').toLowerCase().includes(q) ||
        (r.medida || '').toLowerCase().includes(q) ||
        (r.codigoSiesa || '').toLowerCase().includes(q) ||
        (r.composicion || '').toLowerCase().includes(q) ||
        (r.observacion || '').toLowerCase().includes(q)
      );
    });
  }, [referencias, search, areaFilter, siesaFilter]);

  const paginated = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page, pageSize]);

  const resetForm = () => {
    setReferencia('');
    setArea('Toalla');
    setMedida('');
    setPresentacion('Cortadas');
    setCodigoSiesa('');
    setComposicion('');
    setObservacion('');
    setEditingItem(null);
  };

  const startEdit = (item: MarquillaReferencia) => {
    setEditingItem(item);
    setReferencia(item.referencia || '');
    setArea(item.area || 'Toalla');
    setMedida(item.medida || '');
    setPresentacion(item.presentacion || 'Cortadas');
    setCodigoSiesa(item.codigoSiesa || '');
    setComposicion(item.composicion || '');
    setObservacion(item.observacion || '');
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanRef = referencia.trim().toUpperCase();
    const cleanMed = medida.trim().toUpperCase().replace(/\s*[*×]\s*/g, 'X');
    const cleanCode = codigoSiesa.trim().toUpperCase();

    if (!cleanRef) {
      alert('El nombre o referencia de la marquilla es obligatorio.');
      return;
    }

    // Duplicate check on create
    if (!editingItem) {
      const exists = referencias.find(
        (r) =>
          r.referencia.trim().toUpperCase() === cleanRef &&
          (r.medida || '').trim().toUpperCase() === cleanMed &&
          r.area === area
      );
      if (exists) {
        alert(`Ya existe la referencia "${cleanRef}" (${cleanMed || 'Sin medida'}) en ${area}.`);
        return;
      }
    }

    setSaving(true);
    try {
      const payload = {
        referencia: cleanRef,
        area,
        medida: cleanMed,
        presentacion,
        codigoSiesa: cleanCode,
        composicion: composicion.trim(),
        observacion: observacion.trim(),
      };

      if (editingItem) {
        await updateDoc(doc(db, 'marquillas_referencias', editingItem.id), payload);
      } else {
        await addDoc(collection(db, 'marquillas_referencias'), {
          ...payload,
          creadoPor: userName,
          createdAt: serverTimestamp(),
        });
      }
      resetForm();
      setShowForm(false);
    } catch (err: any) {
      alert('Error guardando referencia: ' + (err.message || 'Error'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item: MarquillaReferencia) => {
    if (!confirm(`¿Eliminar la referencia "${item.referencia}" (${item.medida || 'Sin medida'}) del catálogo?`)) return;
    try {
      await deleteDoc(doc(db, 'marquillas_referencias', item.id));
    } catch (err: any) {
      alert('Error eliminando referencia: ' + (err.message || 'Error'));
    }
  };

  const handleExportCsv = () => {
    const headers = ['Área', 'Referencia / Marquilla', 'Medida', 'Presentación', 'Código SIESA', 'Composición / Detalle', 'Observación'];
    const rows = filtered.map((r) =>
      [r.area, r.referencia, r.medida, r.presentacion, r.codigoSiesa, r.composicion, r.observacion || '']
        .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
        .join(',')
    );
    const csv = '\uFEFF' + [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `catalogo_referencias_marquillas_${todayStr()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const getAreaBadgeClass = (a: MarquillaArea) =>
    a === 'Toalla' ? 'badge-toalla' : a === 'Hamaca' ? 'badge-hamaca' : 'badge-maquila';

  const counts = useMemo(
    () => ({
      toalla: referencias.filter((r) => r.area === 'Toalla').length,
      hamaca: referencias.filter((r) => r.area === 'Hamaca').length,
      otras: referencias.filter((r) => r.area === 'Maquila / Otras').length,
      conSiesa: referencias.filter((r) => Boolean(r.codigoSiesa)).length,
    }),
    [referencias]
  );

  return (
    <div className="mq-card">
      <div className="mq-card-header">
        <h3>
          <i className="fa-solid fa-book" style={{ color: '#209D88' }}></i>
          Catálogo de Referencias de Marquillas
        </h3>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button type="button" className="mq-btn" onClick={handleExportCsv}>
            <i className="fa-solid fa-file-excel" style={{ color: '#059669' }}></i> Exportar CSV
          </button>
          <button
            type="button"
            className="mq-btn mq-btn-primary"
            onClick={() => {
              if (showForm) {
                resetForm();
                setShowForm(false);
              } else {
                resetForm();
                setShowForm(true);
              }
            }}
          >
            <i className={`fa-solid ${showForm ? 'fa-xmark' : 'fa-plus'}`}></i>
            {showForm ? 'Cancelar' : 'Nueva Referencia'}
          </button>
        </div>
      </div>

      {/* Create / Edit Form */}
      {showForm && (
        <form onSubmit={handleSave} className="mq-form-box">
          <h4 style={{ margin: '0 0 12px 0', color: '#0f172a' }}>
            {editingItem ? `Editar Referencia: ${editingItem.referencia}` : 'Registrar Nueva Referencia de Marquilla'}
          </h4>
          <div className="mq-form-grid">
            <div className="mq-field">
              <label>Área / Línea *</label>
              <select value={area} onChange={(e) => setArea(e.target.value as MarquillaArea)}>
                <option value="Toalla">Toalla</option>
                <option value="Hamaca">Hamaca</option>
                <option value="Maquila / Otras">Maquila / Otras</option>
              </select>
            </div>
            <div className="mq-field">
              <label>Referencia / Marquilla *</label>
              <input
                type="text"
                value={referencia}
                onChange={(e) => setReferencia(e.target.value)}
                placeholder="Ej: TELARY CON INSTRUCCIONES, BRH30-28..."
                required
              />
            </div>
            <div className="mq-field">
              <label>Medida</label>
              <input
                type="text"
                value={medida}
                onChange={(e) => setMedida(e.target.value)}
                placeholder="Ej: 70X140, 160X260, UNICA"
              />
            </div>
            <div className="mq-field">
              <label>Presentación Habitual</label>
              <select value={presentacion} onChange={(e) => setPresentacion(e.target.value as MarquillaPresentacion)}>
                <option value="Cortadas">Cortadas</option>
                <option value="Rollo">Rollo</option>
                <option value="Mixto">Mixto</option>
              </select>
            </div>
            <div className="mq-field">
              <label>Código en SIESA (Opcional)</label>
              <input
                type="text"
                value={codigoSiesa}
                onChange={(e) => setCodigoSiesa(e.target.value.toUpperCase())}
                placeholder="Ej: MARQHSINU100%ALG145X190"
              />
            </div>
            <div className="mq-field">
              <label>Composición / Detalle</label>
              <input
                type="text"
                value={composicion}
                onChange={(e) => setComposicion(e.target.value)}
                placeholder="Ej: 100% Algodón, 550 grs..."
              />
            </div>
          </div>

          <div className="mq-field" style={{ marginBottom: '14px' }}>
            <label>Observación (Opcional)</label>
            <input
              type="text"
              value={observacion}
              onChange={(e) => setObservacion(e.target.value)}
              placeholder="Notas sobre código de barras, cliente o especificaciones..."
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <button
              type="button"
              className="mq-btn"
              onClick={() => {
                resetForm();
                setShowForm(false);
              }}
            >
              Cancelar
            </button>
            <button type="submit" className="mq-btn mq-btn-success" disabled={saving}>
              <i className="fa-solid fa-floppy-disk"></i>{' '}
              {saving ? 'Guardando...' : editingItem ? 'Actualizar Referencia' : 'Guardar Referencia'}
            </button>
          </div>
        </form>
      )}

      {/* Summary Strip */}
      <div
        style={{
          display: 'flex',
          gap: '16px',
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
          Total Catálogo: <strong>{referencias.length}</strong>
        </span>
        <span>
          Toalla: <strong style={{ color: '#1d4ed8' }}>{counts.toalla}</strong>
        </span>
        <span>
          Hamaca: <strong style={{ color: '#be185d' }}>{counts.hamaca}</strong>
        </span>
        <span>
          Maquila / Otras: <strong style={{ color: '#6d28d9' }}>{counts.otras}</strong>
        </span>
        <span>
          Con Código SIESA: <strong style={{ color: '#059669' }}>{counts.conSiesa}</strong>
        </span>
      </div>

      {/* Filters Toolbar */}
      <div className="mq-toolbar">
        <div className="mq-search">
          <i className="fa-solid fa-magnifying-glass"></i>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar referencia, medida, código SIESA o composición..."
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}
            >
              ✕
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
          {(
            [
              ['Todas', 'SIESA: Todas'],
              ['ConSiesa', 'Con SIESA'],
              ['SinSiesa', 'Sin SIESA'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={`mq-pill ${siesaFilter === key ? 'active' : ''}`}
              onClick={() => setSiesaFilter(key)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="mq-table-wrap">
        <table className="mq-table">
          <thead>
            <tr>
              <th>Área</th>
              <th>Referencia / Marquilla</th>
              <th>Medida</th>
              <th>Presentación</th>
              <th>Código SIESA</th>
              <th>Composición / Detalle</th>
              <th style={{ textAlign: 'center' }}>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {paginated.length > 0 ? (
              paginated.map((item) => (
                <tr key={item.id}>
                  <td>
                    <span className={`mq-badge ${getAreaBadgeClass(item.area)}`}>{item.area}</span>
                  </td>
                  <td>
                    <strong style={{ color: '#0f172a' }}>{item.referencia}</strong>
                    {item.observacion && (
                      <div style={{ fontSize: '0.75rem', color: '#64748b', fontStyle: 'italic' }}>
                        {item.observacion}
                      </div>
                    )}
                  </td>
                  <td style={{ fontWeight: 600 }}>{item.medida || '---'}</td>
                  <td>{item.presentacion || 'Cortadas'}</td>
                  <td>
                    {item.codigoSiesa ? (
                      <code
                        style={{
                          background: '#f1f5f9',
                          padding: '3px 7px',
                          borderRadius: '6px',
                          fontWeight: 700,
                          color: '#0f172a',
                          fontSize: '0.78rem',
                        }}
                      >
                        {item.codigoSiesa}
                      </code>
                    ) : (
                      <span style={{ color: '#94a3b8', fontSize: '0.8rem' }}>Sin código</span>
                    )}
                  </td>
                  <td style={{ fontSize: '0.82rem', color: '#475569' }}>{item.composicion || '---'}</td>
                  <td>
                    <div style={{ display: 'flex', gap: '5px', justifyContent: 'center' }}>
                      <button
                        type="button"
                        className="mq-btn mq-btn-sm"
                        onClick={() => startEdit(item)}
                        title="Editar referencia"
                      >
                        <i className="fa-solid fa-pen-to-square"></i>
                      </button>
                      <button
                        type="button"
                        className="mq-btn mq-btn-sm mq-btn-danger"
                        onClick={() => handleDelete(item)}
                        title="Eliminar referencia"
                      >
                        <i className="fa-solid fa-trash"></i>
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={7} style={{ textAlign: 'center', padding: '32px', color: '#64748b' }}>
                  No se encontraron referencias que coincidan con tu búsqueda.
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
        itemLabel="referencias"
        pageSizeOptions={[15, 25, 50, 100]}
      />
    </div>
  );
}
