"use client";
import React, { useState, useMemo, useEffect } from 'react';
import { addDoc, collection, deleteDoc, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import PaginationBar from './PaginationBar';
import { DraftSiesa, MarquillaReferencia, MarquillaSolicitudSiesa } from './types';
import { cleanNoteText, findMatchingReferencia, formatDateCO, getLocalTodayStr, normalizeForSearch, normalizeMedida } from './utils';

interface Props {
  solicitudes: MarquillaSolicitudSiesa[];
  referencias: MarquillaReferencia[];
  userName: string;
  draftSiesa?: DraftSiesa | null;
  onClearDraft?: () => void;
}

export default function SolicitudesSiesaTab({
  solicitudes,
  referencias,
  userName,
  draftSiesa,
  onClearDraft,
}: Props) {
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
  const [defaultSiesaEmails, setDefaultSiesaEmails] = useState<Record<string, string>>({
    'COMPRAS-MILADYS YEE': 'compras@contexsas.com',
    SISTEMAS: 'soportesiesa@contexsas.com, sistemas@contexsas.com',
  });
  const [fechaSolicitud, setFechaSolicitud] = useState(getLocalTodayStr());
  const [marquillaSolicitada, setMarquillaSolicitada] = useState('');
  const [medida, setMedida] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [sugerenciaSiesa, setSugerenciaSiesa] = useState('');
  const [sugerenciaManual, setSugerenciaManual] = useState(false);
  const [draftRefId, setDraftRefId] = useState<string>('');
  const [responsable, setResponsable] = useState('COMPRAS-MILADYS YEE');
  const [destinatarioEmail, setDestinatarioEmail] = useState('compras@contexsas.com');
  const [sendAutoEmail, setSendAutoEmail] = useState(true);
  const [sendingEmailId, setSendingEmailId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<{ text: string; kind: 'ok' | 'warn' } | null>(null);

  const buildDefaultSugerencia = (ref: string) => {
    const clean = ref.trim().toUpperCase().replace(/\s+/g, '');
    return clean ? `MARQ${clean}` : '';
  };

  const handleMarquillaChange = (val: string) => {
    setMarquillaSolicitada(val);
    if (!sugerenciaManual) {
      setSugerenciaSiesa(buildDefaultSugerencia(val));
    }
  };

  const showToast = (text: string, kind: 'ok' | 'warn' = 'ok') => {
    setToastMsg({ text, kind });
    setTimeout(() => setToastMsg((cur) => (cur?.text === text ? null : cur)), 5000);
  };

  useEffect(() => {
    fetch('/api/marquillas/notificar')
      .then((r) => r.json())
      .then((data) => {
        const rec = data?.smtp?.siesaRecipients;
        if (rec && typeof rec === 'object') {
          setDefaultSiesaEmails((prev) => ({ ...prev, ...rec }));
          setDestinatarioEmail((cur) => cur || rec['COMPRAS-MILADYS YEE'] || 'compras@contexsas.com');
        }
      })
      .catch(() => {});
  }, []);

  const handleResponsableChange = (val: string) => {
    setResponsable(val);
    if (defaultSiesaEmails[val]) {
      setDestinatarioEmail(defaultSiesaEmails[val]);
    }
  };

  const dispatchSiesaEmail = async (
    recordId: string,
    params: {
      to: string;
      responsable: string;
      fechaSolicitud: string;
      marquillaSolicitada: string;
      medida?: string;
      descripcion?: string;
      sugerenciaSiesa?: string;
      observacion?: string;
      creadoPor?: string;
    }
  ): Promise<{ ok: boolean; sentTo?: string; error?: string }> => {
    try {
      const res = await fetch('/api/marquillas/notificar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tipo: 'solicitud_siesa',
          payload: {
            to: params.to,
            responsable: params.responsable,
            fechaSolicitud: params.fechaSolicitud,
            marquillaSolicitada: params.marquillaSolicitada,
            medida: params.medida || '',
            descripcion: params.descripcion || params.observacion || '',
            sugerenciaSiesa: params.sugerenciaSiesa || '',
            observacion: params.observacion || '',
            creadoPor: params.creadoPor || userName,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        const errText = data?.error || `HTTP ${res.status}`;
        await updateDoc(doc(db, 'marquillas_solicitudes_siesa', recordId), {
          destinatarioEmail: params.to,
          emailError: errText,
        }).catch(() => {});
        return { ok: false, error: errText };
      }
      await updateDoc(doc(db, 'marquillas_solicitudes_siesa', recordId), {
        destinatarioEmail: data.sentTo || params.to,
        emailEnviado: true,
        emailEnviadoEn: new Date().toISOString(),
        emailError: '',
      }).catch(() => {});
      return { ok: true, sentTo: data.sentTo || params.to };
    } catch (err: any) {
      const errText = err?.message || 'Error de red enviando correo';
      await updateDoc(doc(db, 'marquillas_solicitudes_siesa', recordId), {
        emailError: errText,
      }).catch(() => {});
      return { ok: false, error: errText };
    }
  };

  const handleResendSiesaEmail = async (item: MarquillaSolicitudSiesa) => {
    let target =
      (item.destinatarioEmail || '').trim() ||
      defaultSiesaEmails[item.responsable] ||
      'compras@contexsas.com';

    if (!target) {
      const entered = prompt('Ingresa el correo destinatario para esta solicitud SIESA:', '');
      if (!entered || !entered.trim()) return;
      target = entered.trim();
    }

    setSendingEmailId(item.id);
    try {
      const matchedRef =
        (item.referenciaId ? referencias.find((r) => r.id === item.referenciaId) : null) ||
        findMatchingReferencia(referencias, item.marquillaSolicitada);
      const res = await dispatchSiesaEmail(item.id, {
        to: target,
        responsable: item.responsable,
        fechaSolicitud: item.fechaSolicitud,
        marquillaSolicitada: item.marquillaSolicitada,
        medida: item.medida || matchedRef?.medida || '',
        descripcion: item.descripcion || item.observacion || '',
        sugerenciaSiesa: item.sugerenciaSiesa || buildDefaultSugerencia(item.marquillaSolicitada),
        observacion: item.observacion,
        creadoPor: item.creadoPor || userName,
      });
      if (res.ok) {
        showToast(`Solicitud enviada por correo a ${res.sentTo}.`, 'ok');
      } else {
        showToast(`No se pudo enviar el correo: ${res.error}`, 'warn');
      }
    } finally {
      setSendingEmailId(null);
    }
  };

  // Pre-fill form automatically when redirected from Producción Diaria (sin código SIESA)
  useEffect(() => {
    if (!draftSiesa) return;
    const refText = draftSiesa.marquillaSolicitada || '';
    const matched = draftSiesa.referenciaId
      ? referencias.find((r) => r.id === draftSiesa.referenciaId)
      : findMatchingReferencia(referencias, refText);
    setMarquillaSolicitada(refText);
    setMedida(normalizeMedida(draftSiesa.medida || matched?.medida || ''));
    setSugerenciaSiesa(buildDefaultSugerencia(refText));
    setSugerenciaManual(false);
    setDraftRefId(draftSiesa.referenciaId || '');
    setShowForm(true);
    onClearDraft?.();
  }, [draftSiesa, onClearDraft, referencias]);

  // Complete SIESA code modal
  const [editingItem, setEditingItem] = useState<MarquillaSolicitudSiesa | null>(null);
  const [codigoInput, setCodigoInput] = useState('');
  const [fechaCreacionInput, setFechaCreacionInput] = useState(getLocalTodayStr());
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
    const q = normalizeForSearch(search);
    return solicitudes.filter((s) => {
      if (estadoFilter !== 'Todas' && s.estado !== estadoFilter) return false;
      if (respFilter !== 'Todos' && s.responsable !== respFilter) return false;
      if (!q) return true;
      return (
        normalizeForSearch(s.marquillaSolicitada).includes(q) ||
        normalizeForSearch(s.codigoSiesa).includes(q) ||
        normalizeForSearch(s.responsable).includes(q) ||
        normalizeForSearch(s.observacion).includes(q)
      );
    });
  }, [solicitudes, search, estadoFilter, respFilter]);

  const hasActiveFilters = search.trim() !== '' || estadoFilter !== 'Todas' || respFilter !== 'Todos';

  const handleClearFilters = () => {
    setSearch('');
    setEstadoFilter('Todas');
    setRespFilter('Todos');
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!marquillaSolicitada.trim()) {
      alert('Describe la marquilla que necesitas crear en SIESA.');
      return;
    }
    setSaving(true);
    try {
      const matchedRef = draftRefId
        ? referencias.find((r) => r.id === draftRefId) || null
        : findMatchingReferencia(referencias, marquillaSolicitada);
      const finalFecha = fechaSolicitud || getLocalTodayStr();
      const finalMarquilla = marquillaSolicitada.trim().toUpperCase();
      const finalMedida = normalizeMedida(medida) || 'SIN MEDIDAS';
      const finalDesc = cleanNoteText(descripcion).toUpperCase();
      const finalSugerencia =
        sugerenciaSiesa.trim().toUpperCase() || buildDefaultSugerencia(finalMarquilla);
      const finalResp = responsable.trim() || 'COMPRAS-MILADYS YEE';
      const finalDest = (destinatarioEmail || defaultSiesaEmails[finalResp] || '').trim();

      const docRef = await addDoc(collection(db, 'marquillas_solicitudes_siesa'), {
        fechaSolicitud: finalFecha,
        marquillaSolicitada: finalMarquilla,
        medida: finalMedida,
        descripcion: finalDesc,
        sugerenciaSiesa: finalSugerencia,
        referenciaId: matchedRef?.id || draftRefId || '',
        fechaCreacion: '',
        codigoSiesa: '',
        responsable: finalResp,
        destinatarioEmail: finalDest,
        emailEnviado: false,
        observacion: finalDesc,
        estado: 'Pendiente',
        creadoPor: userName,
        createdAt: serverTimestamp(),
      });

      let feedback: { text: string; kind: 'ok' | 'warn' } = {
        text: `Solicitud SIESA registrada para "${finalMarquilla}".`,
        kind: 'ok',
      };

      if (sendAutoEmail && finalDest) {
        const emailRes = await dispatchSiesaEmail(docRef.id, {
          to: finalDest,
          responsable: finalResp,
          fechaSolicitud: finalFecha,
          marquillaSolicitada: finalMarquilla,
          medida: finalMedida,
          descripcion: finalDesc,
          sugerenciaSiesa: finalSugerencia,
          observacion: finalDesc,
          creadoPor: userName,
        });
        if (emailRes.ok) {
          feedback = {
            text: `Solicitud SIESA creada y correo enviado a ${emailRes.sentTo}.`,
            kind: 'ok',
          };
        } else {
          feedback = {
            text: `Solicitud guardada, pero falló el correo (${emailRes.error}). Puedes reenviarlo desde la tabla.`,
            kind: 'warn',
          };
        }
      }

      setMarquillaSolicitada('');
      setMedida('');
      setDescripcion('');
      setSugerenciaSiesa('');
      setSugerenciaManual(false);
      setDraftRefId('');
      setShowForm(false);
      showToast(feedback.text, feedback.kind);
    } catch (err: any) {
      alert('Error creando solicitud: ' + (err.message || 'Error'));
    } finally {
      setSaving(false);
    }
  };

  const openCodeModal = (item: MarquillaSolicitudSiesa) => {
    setEditingItem(item);
    setCodigoInput(item.codigoSiesa || '');
    setFechaCreacionInput(item.fechaCreacion || getLocalTodayStr());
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
        fechaCreacion: fechaCreacionInput || getLocalTodayStr(),
        observacion: cleanNoteText(obsInput),
        estado: 'Creada',
      });

      // Sincronizar automáticamente el código SIESA recién creado con el catálogo de Referencias
      const targetRef =
        (editingItem.referenciaId ? referencias.find((r) => r.id === editingItem.referenciaId) : null) ||
        findMatchingReferencia(referencias, editingItem.marquillaSolicitada);
      if (targetRef && targetRef.codigoSiesa !== cleanCode) {
        await updateDoc(doc(db, 'marquillas_referencias', targetRef.id), {
          codigoSiesa: cleanCode,
        }).catch(() => {});
      }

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
      [
        formatDateCO(s.fechaSolicitud),
        s.marquillaSolicitada,
        s.fechaCreacion ? formatDateCO(s.fechaCreacion) : '',
        s.codigoSiesa,
        s.responsable,
        s.estado,
        cleanNoteText(s.observacion),
      ]
        .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
        .join(',')
    );
    const csv = '\uFEFF' + [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `solicitudes_siesa_marquillas_${getLocalTodayStr()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const paginated = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page, pageSize]);

  return (
    <div className="mq-card">
      {toastMsg && (
        <div
          style={{
            position: 'fixed',
            bottom: '24px',
            right: '24px',
            zIndex: 3500,
            maxWidth: '460px',
            background: toastMsg.kind === 'warn' ? '#fffbeb' : '#ecfdf5',
            border: `1px solid ${toastMsg.kind === 'warn' ? '#fcd34d' : '#6ee7b7'}`,
            color: toastMsg.kind === 'warn' ? '#92400e' : '#065f46',
            borderRadius: '12px',
            padding: '12px 16px',
            boxShadow: '0 12px 28px rgba(15, 23, 42, 0.16)',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            fontSize: '0.85rem',
            fontWeight: 600,
          }}
        >
          <i className={`fa-solid ${toastMsg.kind === 'warn' ? 'fa-triangle-exclamation' : 'fa-circle-check'}`}></i>
          <span>{toastMsg.text}</span>
        </div>
      )}

      <div className="mq-card-header">
        <h3>
          <i className="fa-solid fa-database" style={{ color: '#209D88' }}></i>
          Solicitudes de Creación de Marquillas en SIESA
        </h3>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button type="button" className="mq-btn" onClick={handleExportCsv}>
            <i className="fa-solid fa-file-excel" style={{ color: '#059669' }}></i> Exportar CSV
          </button>
          <button type="button" className="mq-btn mq-btn-primary" onClick={() => setShowForm(true)}>
            <i className="fa-solid fa-plus"></i>
            Nueva Solicitud SIESA
          </button>
        </div>
      </div>

      {showForm && (
        <div className="mq-modal-overlay" onClick={() => !saving && setShowForm(false)}>
          <div className="mq-modal-content" style={{ maxWidth: '560px' }} onClick={(e) => e.stopPropagation()}>
            <div className="mq-modal-header">
              <h3>
                <i className="fa-solid fa-database" style={{ color: '#0f766e', marginRight: '8px' }}></i>
                Nueva Solicitud de Creación en SIESA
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
              <div className="mq-form-grid" style={{ gridTemplateColumns: '1fr 1fr', marginBottom: '12px' }}>
                <div className="mq-field">
                  <label>Marquilla *</label>
                  <input
                    type="text"
                    value={marquillaSolicitada}
                    onChange={(e) => handleMarquillaChange(e.target.value)}
                    placeholder="Ej: MOH35-X1"
                    required
                  />
                </div>
                <div className="mq-field">
                  <label>Medidas</label>
                  <input
                    type="text"
                    value={medida}
                    onChange={(e) => setMedida(e.target.value)}
                    onBlur={() => setMedida((v) => (v.trim() ? normalizeMedida(v) : ''))}
                    placeholder="SIN MEDIDAS (si se deja vacío)"
                  />
                </div>
                <div className="mq-field">
                  <label>Descripción</label>
                  <input
                    type="text"
                    value={descripcion}
                    onChange={(e) => setDescripcion(e.target.value)}
                    placeholder="Ej: LA SIESTA"
                  />
                </div>
                <div className="mq-field">
                  <label>Sugerencia Código SIESA</label>
                  <input
                    type="text"
                    value={sugerenciaSiesa}
                    onChange={(e) => {
                      setSugerenciaManual(true);
                      setSugerenciaSiesa(e.target.value.toUpperCase());
                    }}
                    placeholder="Ej: MARQMOH35-X1"
                  />
                </div>
                <div className="mq-field">
                  <label>Persona / Área a Cargo *</label>
                  <select value={responsable} onChange={(e) => handleResponsableChange(e.target.value)}>
                    <option value="COMPRAS-MILADYS YEE">COMPRAS - MILADYS YEE</option>
                    <option value="SISTEMAS">SISTEMAS</option>
                  </select>
                </div>
                <div className="mq-field">
                  <label>Correo(s) destinatario(s)</label>
                  <input
                    type="text"
                    value={destinatarioEmail}
                    onChange={(e) => setDestinatarioEmail(e.target.value)}
                    placeholder="Ej: compras@contexsas.com"
                  />
                </div>
              </div>
              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  fontSize: '0.82rem',
                  fontWeight: 600,
                  color: '#0f766e',
                  background: '#f0fdfa',
                  border: '1px solid #99f6e4',
                  borderRadius: '8px',
                  padding: '8px 12px',
                  marginBottom: '14px',
                  cursor: 'pointer',
                }}
              >
                <input
                  type="checkbox"
                  checked={sendAutoEmail}
                  onChange={(e) => setSendAutoEmail(e.target.checked)}
                />
                <span>
                  <i className="fa-solid fa-envelope-circle-check" style={{ marginRight: '6px' }}></i>
                  Enviar correo automático con la referencia al área encargada
                </span>
              </label>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', paddingTop: '12px', borderTop: '1px solid #e2e8f0' }}>
                <button type="button" className="mq-btn" onClick={() => setShowForm(false)} disabled={saving}>Cancelar</button>
                <button type="submit" className="mq-btn mq-btn-success" disabled={saving}>
                  <i className="fa-solid fa-paper-plane"></i> {saving ? 'Guardando...' : 'Enviar Solicitud'}
                </button>
              </div>
            </form>
          </div>
        </div>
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
                  <td style={{ fontWeight: 600 }}>{formatDateCO(s.fechaSolicitud)}</td>
                  <td>
                    <strong>{s.marquillaSolicitada}</strong>
                    {s.observacion && (
                      <div style={{ fontSize: '0.75rem', color: '#475569', fontStyle: 'italic' }}>{cleanNoteText(s.observacion)}</div>
                    )}
                  </td>
                  <td>{s.fechaCreacion ? formatDateCO(s.fechaCreacion) : '---'}</td>
                  <td>
                    {s.codigoSiesa ? (
                      <code style={{ background: '#f1f5f9', padding: '3px 7px', borderRadius: '6px', fontWeight: 700, color: '#0f172a' }}>
                        {s.codigoSiesa}
                      </code>
                    ) : (
                      <span style={{ color: '#94a3b8', fontStyle: 'italic' }}>Sin asignar</span>
                    )}
                  </td>
                  <td style={{ fontSize: '0.82rem' }}>
                    <div>{s.responsable}</div>
                    {s.emailEnviado ? (
                      <div
                        style={{ fontSize: '0.72rem', color: '#059669', marginTop: '2px', fontWeight: 600 }}
                        title={`Enviado a ${s.destinatarioEmail || ''}`}
                      >
                        <i className="fa-solid fa-envelope-circle-check"></i> Correo enviado
                      </div>
                    ) : s.emailError ? (
                      <div
                        style={{ fontSize: '0.72rem', color: '#b45309', marginTop: '2px', fontWeight: 600 }}
                        title={s.emailError}
                      >
                        <i className="fa-solid fa-triangle-exclamation"></i> Error de correo
                      </div>
                    ) : null}
                  </td>
                  <td>
                    <span className={`mq-badge ${s.estado === 'Creada' ? 'badge-cumplido' : 'badge-pendiente'}`}>
                      {s.estado}
                    </span>
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: '5px', justifyContent: 'center', flexWrap: 'wrap' }}>
                      {s.estado === 'Pendiente' && (
                        <button
                          type="button"
                          className="mq-btn mq-btn-sm"
                          disabled={sendingEmailId === s.id}
                          onClick={() => handleResendSiesaEmail(s)}
                          title={
                            s.emailEnviado
                              ? `Reenviar correo a ${s.destinatarioEmail || s.responsable}`
                              : `Enviar solicitud por correo a ${s.destinatarioEmail || defaultSiesaEmails[s.responsable] || s.responsable}`
                          }
                        >
                          <i
                            className={`fa-solid ${sendingEmailId === s.id ? 'fa-spinner fa-spin' : 'fa-paper-plane'}`}
                            style={{ color: '#0284c7' }}
                          ></i>{' '}
                          {sendingEmailId === s.id ? 'Enviando...' : s.emailEnviado ? 'Reenviar' : 'Correo'}
                        </button>
                      )}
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
                <td colSpan={7} style={{ padding: '24px' }}>
                  <div className="mq-empty-state">
                    <i className="fa-solid fa-filter-circle-xmark" style={{ fontSize: '1.5rem', color: '#475569' }}></i>
                    <div style={{ fontWeight: 700, color: '#0f172a' }}>
                      No se encontraron solicitudes con esos criterios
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

