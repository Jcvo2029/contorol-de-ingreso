"use client";
import React, { useState, useRef, useEffect, useMemo } from 'react';
import { addDoc, collection, deleteDoc, doc, onSnapshot, orderBy, query, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { EMAIL_PASSWORDS_CATALOG } from '@/lib/emailPasswordsCatalog';
import SignatureCanvas from 'react-signature-canvas';
import PaginationBar from './PaginationBar';
import SearchableReferenciaSelect from './SearchableReferenciaSelect';
import {
  DraftAprobacion,
  MarquillaAprobacion,
  MarquillaAprobacionItem,
  MarquillaReferencia,
} from './types';
import {
  DECLARACION_AUTORIZACION,
  DECLARACION_OFICIAL,
  downloadAprobacionMarquillaPdf,
  formatLongDateCO,
  getAprobacionItems,
} from './aprobacionPdf';
import {
  cleanNoteText,
  findMatchingReferencia,
  formatDateCO,
  getLocalTodayStr,
  normalizeForSearch,
  normalizeMedida,
} from './utils';

interface Props {
  aprobaciones: MarquillaAprobacion[];
  referencias: MarquillaReferencia[];
  userName: string;
  draftAprobacion?: DraftAprobacion | null;
  onClearDraft?: () => void;
}

interface PersonaVentas {
  id: string;
  name: string;
  area?: string;
  cargo?: string;
  email?: string;
  office365Email?: string;
  visitorType?: string;
  status?: string;
}

function isPersonalVentas(p: PersonaVentas): boolean {
  if (!p.name || !p.name.trim()) return false;
  if (p.status === 'Inactivo') return false;
  if (p.visitorType === 'Proveedor/Cliente') return false;

  const areaNorm = (p.area || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

  const emailNorm = `${p.email || ''} ${p.office365Email || ''}`.toLowerCase();

  const areaEsVentas = /\b(ventas?|vendedores?)\b/.test(areaNorm);
  const emailEsVentas = /\b(auxventas\d*|ventas)@/.test(emailNorm);

  return areaEsVentas || emailEsVentas;
}

function generateApprovalToken(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().replace(/-/g, '');
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
}

async function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 800;
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w > h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        canvas.getContext('2d')?.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.onerror = reject;
      img.src = String(reader.result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function createEmptyItem(): MarquillaAprobacionItem {
  return { referencia: '', medida: '', imagenMuestra: null };
}

function resolveVentasEmail(persona?: PersonaVentas | null, fallbackName?: string): string {
  const direct = (persona?.email || persona?.office365Email || '')
    .split(/[,;\s]+/)
    .map((e) => e.trim().toLowerCase())
    .find((e) => e.includes('@'));
  if (direct) return direct;

  const targetName = normalizeForSearch(persona?.name || fallbackName);
  if (!targetName) return '';
  const match = EMAIL_PASSWORDS_CATALOG.find(
    (entry) =>
      normalizeForSearch(entry.name) === targetName ||
      normalizeForSearch(entry.name).includes(targetName) ||
      targetName.includes(normalizeForSearch(entry.name))
  );
  return match?.email?.toLowerCase() || '';
}

export default function AprobacionTab({
  aprobaciones,
  referencias,
  userName,
  draftAprobacion,
  onClearDraft,
}: Props) {
  const [showForm, setShowForm] = useState(false);
  const [showMoreFields, setShowMoreFields] = useState(false);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);

  useEffect(() => {
    setPage(1);
  }, [search]);

  // Form fields (supports 1 or multiple marquillas!)
  const [selectedAprobadorId, setSelectedAprobadorId] = useState('');
  const [nombre, setNombre] = useState('');
  const [cargo, setCargo] = useState('');
  const [aprobadorEmail, setAprobadorEmail] = useState('');
  const [fecha, setFecha] = useState(getLocalTodayStr());
  const [items, setItems] = useState<MarquillaAprobacionItem[]>([createEmptyItem()]);
  const [pedido, setPedido] = useState('');
  const [observacion, setObservacion] = useState('');
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [copiedLinkId, setCopiedLinkId] = useState<string | null>(null);
  const [sendAutoEmail, setSendAutoEmail] = useState(true);
  const [sendingEmailId, setSendingEmailId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<{ text: string; kind: 'ok' | 'warn' } | null>(null);
  const [draftMeta, setDraftMeta] = useState<DraftAprobacion | null>(null);

  const showToast = (text: string, kind: 'ok' | 'warn' = 'ok') => {
    setToastMsg({ text, kind });
    setTimeout(() => setToastMsg((cur) => (cur?.text === text ? null : cur)), 5000);
  };

  // Pre-fill form automatically when redirected from Requisiciones (marquilla nueva)
  useEffect(() => {
    if (!draftAprobacion) return;
    setItems([
      {
        referencia: draftAprobacion.marquillaReferencia || '',
        medida: normalizeMedida(draftAprobacion.medida),
        imagenMuestra: null,
      },
    ]);
    setPedido(draftAprobacion.pedido || '');
    setDraftMeta(draftAprobacion);
    setShowMoreFields(false);
    setShowForm(true);
    onClearDraft?.();
  }, [draftAprobacion, onClearDraft]);

  // Authorized approvers: active personnel from Ventas only
  const [personalVentas, setPersonalVentas] = useState<PersonaVentas[]>([]);
  const [loadingVentas, setLoadingVentas] = useState(true);

  useEffect(() => {
    const q = query(collection(db, 'personas'), orderBy('name', 'asc'));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<PersonaVentas, 'id'>) }))
          .filter(isPersonalVentas);
        setPersonalVentas(list);
        setLoadingVentas(false);
      },
      (err) => {
        console.error('Error cargando personal de Ventas:', err);
        setLoadingVentas(false);
      }
    );
    return () => unsub();
  }, []);

  // Post-creation fullscreen signature modal state
  const [signingItem, setSigningItem] = useState<MarquillaAprobacion | null>(null);
  const [savingFirma, setSavingFirma] = useState(false);
  const sigRef = useRef<SignatureCanvas | null>(null);
  const sigWrapRef = useRef<HTMLDivElement | null>(null);
  const [sigSize, setSigSize] = useState({ width: 900, height: 420 });

  // Printable view modal
  const [viewRecord, setViewRecord] = useState<MarquillaAprobacion | null>(null);

  useEffect(() => {
    if (!signingItem) return;
    const sync = () => {
      if (sigWrapRef.current) {
        const w = Math.floor(sigWrapRef.current.clientWidth);
        const h = Math.floor(sigWrapRef.current.clientHeight);
        if (w > 120 && h > 120) {
          setSigSize({ width: w, height: h });
        }
      }
    };
    const raf = requestAnimationFrame(sync);
    window.addEventListener('resize', sync);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', sync);
    };
  }, [signingItem]);

  const updateFormItem = (index: number, patch: Partial<MarquillaAprobacionItem>) => {
    setItems((prev) => prev.map((it, i) => (i === index ? { ...it, ...patch } : it)));
  };

  const handleSamplePhoto = async (index: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file);
      updateFormItem(index, { imagenMuestra: dataUrl });
    } catch {
      alert('No se pudo procesar la imagen seleccionada.');
    }
  };

  const generateConsecutivo = () => {
    let maxNum = 0;
    aprobaciones.forEach((a) => {
      const m = (a.consecutivo || '').match(/APR-(\d+)/i);
      if (m) {
        const n = parseInt(m[1], 10);
        if (n > maxNum) maxNum = n;
      }
    });
    return `APR-${String(maxNum + 1).padStart(4, '0')}`;
  };

  const handleSelectAprobador = (personaId: string) => {
    setSelectedAprobadorId(personaId);
    const found = personalVentas.find((p) => p.id === personaId);
    if (found) {
      setNombre(found.name.trim());
      setAprobadorEmail(resolveVentasEmail(found));
      if (found.cargo && found.cargo.trim()) {
        setCargo(found.cargo.trim());
      } else if (!cargo.trim() || cargo.trim() === 'Ventas') {
        setCargo('Ventas');
      }
    } else {
      setNombre('');
      setAprobadorEmail('');
    }
  };

  const getPublicBaseUrl = () => {
    const envUrl = (process.env.NEXT_PUBLIC_APP_URL || '').trim();
    if (envUrl) return envUrl.replace(/\/$/, '');
    return typeof window !== 'undefined' ? window.location.origin : '';
  };

  const dispatchAprobacionEmail = async (
    recordId: string,
    params: {
      to: string;
      aprobadorNombre: string;
      consecutivo: string;
      fecha: string;
      items: MarquillaAprobacionItem[];
      observacion?: string;
      creadoPor?: string;
      token: string;
    }
  ): Promise<{ ok: boolean; sentTo?: string; error?: string }> => {
    const approvalUrl = `${getPublicBaseUrl()}/aprobar-marquilla/${params.token}`;
    try {
      const res = await fetch('/api/marquillas/notificar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tipo: 'aprobacion_ventas',
          payload: {
            to: params.to,
            aprobadorNombre: params.aprobadorNombre,
            consecutivo: params.consecutivo,
            fecha: params.fecha,
            items: params.items,
            observacion: params.observacion || '',
            creadoPor: params.creadoPor || userName,
            approvalUrl,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        const errText = data?.error || `HTTP ${res.status}`;
        await updateDoc(doc(db, 'marquillas_aprobaciones', recordId), {
          aprobadorEmail: params.to,
          emailError: errText,
        }).catch(() => {});
        return { ok: false, error: errText };
      }
      await updateDoc(doc(db, 'marquillas_aprobaciones', recordId), {
        aprobadorEmail: data.sentTo || params.to,
        emailEnviado: true,
        emailEnviadoA: data.sentTo || params.to,
        emailEnviadoEn: new Date().toISOString(),
        emailError: '',
      }).catch(() => {});
      return { ok: true, sentTo: data.sentTo || params.to };
    } catch (err: any) {
      const errText = err?.message || 'Error de red enviando correo';
      await updateDoc(doc(db, 'marquillas_aprobaciones', recordId), {
        emailError: errText,
      }).catch(() => {});
      return { ok: false, error: errText };
    }
  };

  const handleResendEmail = async (record: MarquillaAprobacion) => {
    let targetEmail =
      (record.aprobadorEmail || '').trim() ||
      resolveVentasEmail(
        personalVentas.find((p) => normalizeForSearch(p.name) === normalizeForSearch(record.nombre)),
        record.nombre
      );

    if (!targetEmail) {
      const entered = prompt(
        `No hay un correo guardado para ${record.nombre}. Ingresa el correo destinatario:`,
        ''
      );
      if (!entered || !entered.trim()) return;
      targetEmail = entered.trim().toLowerCase();
    }

    setSendingEmailId(record.id);
    try {
      let token = record.approvalToken;
      if (!token) {
        token = generateApprovalToken();
        await updateDoc(doc(db, 'marquillas_aprobaciones', record.id), {
          approvalToken: token,
          estadoAprobacion: record.firma ? 'Aprobada' : 'Pendiente',
        });
      }

      const recItems = getAprobacionItems(record, resolveRecordMedida(record));
      const result = await dispatchAprobacionEmail(record.id, {
        to: targetEmail,
        aprobadorNombre: record.nombre,
        consecutivo: record.consecutivo,
        fecha: record.fecha,
        items: recItems,
        observacion: record.observacion,
        creadoPor: record.creadoPor || userName,
        token,
      });

      if (result.ok) {
        showToast(`Correo enviado a ${result.sentTo} (${record.consecutivo}).`, 'ok');
      } else {
        showToast(`No se pudo enviar el correo: ${result.error}`, 'warn');
      }
    } finally {
      setSendingEmailId(null);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const aprobadorValido = personalVentas.find((p) => p.id === selectedAprobadorId);
    if (!aprobadorValido || !nombre.trim()) {
      alert('Selecciona un aprobador autorizado del personal de Ventas.');
      return;
    }

    const validItems = items
      .map((it) => ({
        referencia: it.referencia.trim().toUpperCase(),
        medida: normalizeMedida(it.medida),
        imagenMuestra: it.imagenMuestra || null,
      }))
      .filter((it) => it.referencia.length > 0);

    if (validItems.length === 0) {
      alert('Ingresa al menos una referencia de marquilla.');
      return;
    }

    const finalCargo = cargo.trim() || 'Ventas';
    const finalEmail = aprobadorEmail.trim().toLowerCase();
    const token = generateApprovalToken();
    const first = validItems[0];
    const cleanObs = cleanNoteText(observacion);
    const finalFecha = fecha || getLocalTodayStr();

    setSaving(true);
    try {
      const consecutivo = generateConsecutivo();
      const docRef = await addDoc(collection(db, 'marquillas_aprobaciones'), {
        consecutivo,
        nombre: nombre.trim(),
        cargo: finalCargo,
        aprobadorEmail: finalEmail,
        fecha: finalFecha,
        marquillaReferencia:
          validItems.length === 1
            ? first.referencia
            : `${first.referencia} (+${validItems.length - 1})`,
        medida: first.medida,
        pedido: pedido.trim(),
        imagenMuestra: first.imagenMuestra || null,
        items: validItems,
        firma: null,
        approvalToken: token,
        estadoAprobacion: 'Pendiente',
        emailEnviado: false,
        observacion: cleanObs,
        creadoPor: userName,
        createdAt: serverTimestamp(),
      });

      let emailFeedback: { text: string; kind: 'ok' | 'warn' } = {
        text: `Aprobación ${consecutivo} creada. Puedes copiar el enlace para Ventas.`,
        kind: 'ok',
      };

      if (sendAutoEmail && finalEmail) {
        const emailRes = await dispatchAprobacionEmail(docRef.id, {
          to: finalEmail,
          aprobadorNombre: nombre.trim(),
          consecutivo,
          fecha: finalFecha,
          items: validItems,
          observacion: cleanObs,
          creadoPor: userName,
          token,
        });
        if (emailRes.ok) {
          emailFeedback = {
            text: `Aprobación ${consecutivo} creada y correo enviado a ${emailRes.sentTo}.`,
            kind: 'ok',
          };
        } else {
          emailFeedback = {
            text: `Aprobación ${consecutivo} creada, pero falló el correo (${emailRes.error}). Puedes reenviarlo o copiar el enlace.`,
            kind: 'warn',
          };
        }
      }

      setSelectedAprobadorId('');
      setNombre('');
      setCargo('');
      setAprobadorEmail('');
      setItems([createEmptyItem()]);
      setPedido('');
      setObservacion('');
      setShowForm(false);
      showToast(emailFeedback.text, emailFeedback.kind);
    } catch (err: any) {
      alert('Error guardando aprobación: ' + (err.message || 'Error'));
    } finally {
      setSaving(false);
    }
  };

  const handleSaveFirma = async () => {
    if (!signingItem) return;
    if (!sigRef.current || sigRef.current.isEmpty()) {
      alert('Por favor, dibuja la firma antes de guardar.');
      return;
    }

    let firmaData: string | null = null;
    try {
      firmaData = sigRef.current.getTrimmedCanvas().toDataURL('image/png');
    } catch {
      firmaData = sigRef.current.getCanvas().toDataURL('image/png');
    }

    setSavingFirma(true);
    try {
      const today = getLocalTodayStr();
      await updateDoc(doc(db, 'marquillas_aprobaciones', signingItem.id), {
        firma: firmaData,
        estadoAprobacion: 'Aprobada',
        fechaAprobacion: today,
        motivoRechazo: '',
      });

      // Agregar al catálogo todas las marquillas aprobadas que aún no existan
      const allItems = getAprobacionItems(signingItem);
      for (const it of allItems) {
        if (!it.referencia.trim()) continue;
        const existingRef = findMatchingReferencia(referencias, it.referencia, it.medida);
        if (!existingRef) {
          await addDoc(collection(db, 'marquillas_referencias'), {
            referencia: it.referencia.trim().toUpperCase(),
            area: draftMeta?.area || 'Toalla',
            medida: normalizeMedida(it.medida),
            presentacion: draftMeta?.presentacion || 'Cortadas',
            codigoSiesa: '',
            composicion: '',
            observacion: `Aprobada por ${signingItem.nombre} (${signingItem.consecutivo})`,
            creadoPor: userName,
            createdAt: serverTimestamp(),
          }).catch(() => {});
        }
      }

      if (viewRecord && viewRecord.id === signingItem.id) {
        setViewRecord({
          ...viewRecord,
          firma: firmaData,
          estadoAprobacion: 'Aprobada',
          fechaAprobacion: today,
        });
      }
      setSigningItem(null);
      showToast(`Firma guardada para ${signingItem.consecutivo}.`);
    } catch (err: any) {
      alert('Error guardando la firma: ' + (err.message || 'Error'));
    } finally {
      setSavingFirma(false);
    }
  };

  const handleCopyVentasLink = async (record: MarquillaAprobacion) => {
    try {
      let token = record.approvalToken;
      if (!token) {
        token = generateApprovalToken();
        await updateDoc(doc(db, 'marquillas_aprobaciones', record.id), {
          approvalToken: token,
          estadoAprobacion: record.firma ? 'Aprobada' : 'Pendiente',
        });
      }
      const url = `${window.location.origin}/aprobar-marquilla/${token}`;
      await navigator.clipboard.writeText(url);
      setCopiedLinkId(record.id);
      showToast(`Enlace de aprobación copiado para ${record.nombre}.`);
      setTimeout(() => setCopiedLinkId((cur) => (cur === record.id ? null : cur)), 2000);
    } catch (err: any) {
      alert('No se pudo copiar el enlace: ' + (err.message || 'Error'));
    }
  };

  const handleDelete = async (item: MarquillaAprobacion) => {
    if (!confirm(`¿Eliminar la aprobación ${item.consecutivo} (${item.marquillaReferencia})?`)) return;
    try {
      await deleteDoc(doc(db, 'marquillas_aprobaciones', item.id));
    } catch (err: any) {
      alert('Error eliminando registro: ' + (err.message || 'Error'));
    }
  };

  const resolveRecordMedida = (record: MarquillaAprobacion): string => {
    if (record.medida && record.medida.trim()) return normalizeMedida(record.medida);
    const refMatch = findMatchingReferencia(referencias, record.marquillaReferencia);
    if (refMatch?.medida) return normalizeMedida(refMatch.medida);
    return '';
  };

  const handleDownloadPdf = async (record: MarquillaAprobacion | null) => {
    const key = record ? record.id : '__blank__';
    setDownloadingId(key);
    try {
      const fallbackMed = record ? resolveRecordMedida(record) : '';
      await downloadAprobacionMarquillaPdf(record, fallbackMed);
    } catch (err: any) {
      alert('Error generando el PDF: ' + (err.message || 'Error'));
    } finally {
      setDownloadingId(null);
    }
  };

  const filtered = aprobaciones.filter((a) => {
    const q = normalizeForSearch(search);
    if (!q) return true;
    const itemsStr = (a.items || []).map((it) => `${it.referencia} ${it.medida}`).join(' ');
    return (
      normalizeForSearch(a.consecutivo).includes(q) ||
      normalizeForSearch(a.nombre).includes(q) ||
      normalizeForSearch(a.cargo).includes(q) ||
      normalizeForSearch(a.marquillaReferencia).includes(q) ||
      normalizeForSearch(itemsStr).includes(q) ||
      normalizeForSearch(a.pedido).includes(q)
    );
  });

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
          <i className="fa-solid fa-stamp" style={{ color: '#0f766e' }}></i>
          Aprobación de Marquillas (Digital y PDF Descargable)
        </h3>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="mq-btn mq-btn-teal"
            disabled={downloadingId === '__blank__'}
            onClick={() => handleDownloadPdf(null)}
            title="Descargar formato oficial en blanco en formato PDF listo para imprimir"
          >
            <i className="fa-solid fa-file-pdf"></i>
            {downloadingId === '__blank__' ? 'Generando PDF...' : 'Descargar Formato en Blanco (PDF)'}
          </button>
          <button
            type="button"
            className="mq-btn mq-btn-primary"
            onClick={() => {
              setItems([createEmptyItem()]);
              setShowMoreFields(false);
              setShowForm(true);
            }}
          >
            <i className="fa-solid fa-plus"></i>
            Nueva Aprobación de Marquilla
          </button>
        </div>
      </div>

      {/* Create Multi-Marquilla Approval Modal */}
      {showForm && (
        <div className="mq-modal-overlay" onClick={() => !saving && setShowForm(false)}>
          <div className="mq-modal-content" style={{ maxWidth: '620px' }} onClick={(e) => e.stopPropagation()}>
            <div className="mq-modal-header">
              <h3>
                <i className="fa-solid fa-stamp" style={{ color: '#0f766e', marginRight: '8px' }}></i>
                Nueva Aprobación de Marquillas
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
            <form onSubmit={handleSave}>
              <div className="mq-form-grid" style={{ gridTemplateColumns: '1fr 1fr', marginBottom: '12px' }}>
                <div className="mq-field">
                  <label>Aprobador (Solo Ventas) *</label>
                  <select
                    value={selectedAprobadorId}
                    onChange={(e) => handleSelectAprobador(e.target.value)}
                    required
                    disabled={loadingVentas || personalVentas.length === 0}
                  >
                    <option value="">
                      {loadingVentas
                        ? 'Cargando Ventas...'
                        : personalVentas.length === 0
                          ? 'Sin personal en Ventas'
                          : 'Seleccionar usuario de Ventas'}
                    </option>
                    {personalVentas.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="mq-field">
                  <label>Correo para notificación</label>
                  <input
                    type="email"
                    value={aprobadorEmail}
                    onChange={(e) => setAprobadorEmail(e.target.value)}
                    placeholder="Ej: ventas@contexsas.com"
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
                  Enviar correo automático a Ventas con enlace de aprobación en 1 clic
                </span>
              </label>

              {/* Multi-marquilla list */}
              <div style={{ marginBottom: '12px' }}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: '8px',
                  }}
                >
                  <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#334155', textTransform: 'uppercase' }}>
                    Marquillas a aprobar ({items.length})
                  </span>
                  <button
                    type="button"
                    className="mq-btn mq-btn-sm mq-btn-teal"
                    onClick={() => setItems((prev) => [...prev, createEmptyItem()])}
                  >
                    <i className="fa-solid fa-plus"></i> Agregar otra marquilla
                  </button>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {items.map((it, idx) => (
                    <div
                      key={idx}
                      style={{
                        border: '1px solid #cbd5e1',
                        borderRadius: '10px',
                        padding: '11px 12px',
                        background: '#f8fafc',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          marginBottom: '8px',
                        }}
                      >
                        <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#0f766e' }}>
                          Marquilla #{idx + 1}
                        </span>
                        {items.length > 1 && (
                          <button
                            type="button"
                            className="mq-btn mq-btn-sm mq-btn-danger"
                            onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                            style={{ padding: '2px 7px' }}
                            title="Quitar esta marquilla"
                          >
                            <i className="fa-solid fa-xmark"></i>
                          </button>
                        )}
                      </div>

                      <div className="mq-form-grid" style={{ gridTemplateColumns: '1.6fr 1fr', marginBottom: '8px' }}>
                        <div className="mq-field">
                          <label>Referencia / Marquilla *</label>
                          <SearchableReferenciaSelect
                            value={it.referencia}
                            referencias={referencias}
                            onChangeText={(txt) => updateFormItem(idx, { referencia: txt })}
                            onSelectReferencia={(found) => {
                              updateFormItem(idx, {
                                referencia: found.referencia,
                                medida: found.medida ? normalizeMedida(found.medida) : it.medida,
                              });
                            }}
                            placeholder="Buscar marquilla..."
                          />
                        </div>
                        <div className="mq-field">
                          <label>Medida</label>
                          <input
                            type="text"
                            value={it.medida}
                            onChange={(e) => updateFormItem(idx, { medida: e.target.value })}
                            onBlur={() => updateFormItem(idx, { medida: normalizeMedida(it.medida) })}
                            placeholder="Ej: 70x140"
                          />
                        </div>
                      </div>

                      <div className="mq-field">
                        <label>Foto de muestra (Opcional)</label>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => handleSamplePhoto(idx, e)}
                            style={{ flex: 1 }}
                          />
                          {it.imagenMuestra && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <img
                                src={it.imagenMuestra}
                                alt={`Muestra ${idx + 1}`}
                                style={{ height: '40px', borderRadius: '6px', border: '1px solid #cbd5e1' }}
                              />
                              <button
                                type="button"
                                className="mq-btn mq-btn-sm mq-btn-danger"
                                onClick={() => updateFormItem(idx, { imagenMuestra: null })}
                                style={{ padding: '3px 7px' }}
                              >
                                <i className="fa-solid fa-trash"></i>
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div style={{ marginBottom: '14px' }}>
                <button
                  type="button"
                  onClick={() => setShowMoreFields((v) => !v)}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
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
                    {showMoreFields ? 'Ocultar opciones adicionales' : 'Más opciones (Cargo, Fecha, Observación)'}
                  </span>
                  <span style={{ fontSize: '0.74rem', color: '#64748b' }}>
                    {[cargo || 'Ventas', formatDateCO(fecha)].filter(Boolean).join(' • ')}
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
                        <label>Cargo *</label>
                        <input
                          type="text"
                          value={cargo}
                          onChange={(e) => setCargo(e.target.value)}
                          placeholder="Ej: Auxiliar de Ventas"
                          required
                        />
                      </div>
                      <div className="mq-field">
                        <label>Fecha *</label>
                        <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} required />
                      </div>
                    </div>
                    <div className="mq-field">
                      <label>Observación (Opcional)</label>
                      <input type="text" value={observacion} onChange={(e) => setObservacion(e.target.value)} placeholder="Comentarios adicionales..." />
                    </div>
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', paddingTop: '12px', borderTop: '1px solid #e2e8f0' }}>
                <button type="button" className="mq-btn" onClick={() => setShowForm(false)} disabled={saving}>Cancelar</button>
                <button type="submit" className="mq-btn mq-btn-success" disabled={saving}>
                  <i className="fa-solid fa-check"></i> {saving ? 'Guardando...' : 'Crear Aprobación'}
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
            placeholder="Buscar por consecutivo, referencia, nombre o cargo..."
          />
        </div>
      </div>

      <div className="mq-table-wrap">
        <table className="mq-table">
          <thead>
            <tr>
              <th>Consecutivo / Fecha</th>
              <th>Referencia(s) / Marquilla</th>
              <th>Aprobado Por</th>
              <th>Estado / Muestra</th>
              <th style={{ textAlign: 'center' }}>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {paginated.length > 0 ? (
              paginated.map((a) => {
                const recItems = getAprobacionItems(a, resolveRecordMedida(a));
                const isApproved = Boolean(a.firma) || a.estadoAprobacion === 'Aprobada';
                const isRejected = a.estadoAprobacion === 'Rechazada' && !isApproved;
                const hasAnyPhoto = recItems.some((it) => Boolean(it.imagenMuestra));
                return (
                  <tr key={a.id}>
                    <td>
                      <strong>{a.consecutivo}</strong>
                      <div style={{ fontSize: '0.76rem', color: '#475569' }}>{formatDateCO(a.fecha)}</div>
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                        <strong>{recItems[0]?.referencia || a.marquillaReferencia}</strong>
                        {recItems.length > 1 && (
                          <span className="mq-badge badge-toalla">+{recItems.length - 1} más</span>
                        )}
                      </div>
                      {recItems.length > 1 ? (
                        <div style={{ fontSize: '0.74rem', color: '#475569', marginTop: '2px' }}>
                          {recItems.map((it) => `${it.referencia}${it.medida ? ` (${it.medida})` : ''}`).join(' • ')}
                        </div>
                      ) : recItems[0]?.medida ? (
                        <div style={{ fontSize: '0.75rem', color: '#475569' }}>Medida: {recItems[0].medida}</div>
                      ) : null}
                      {isRejected && a.motivoRechazo && (
                        <div style={{ fontSize: '0.75rem', color: '#dc2626', marginTop: '3px', fontWeight: 600 }}>
                          Corrección solicitada: {a.motivoRechazo}
                        </div>
                      )}
                    </td>
                    <td>
                      <strong>{a.nombre}</strong>
                      <div style={{ fontSize: '0.76rem', color: '#475569' }}>{a.cargo}</div>
                      {a.emailEnviado ? (
                        <div
                          style={{ fontSize: '0.72rem', color: '#059669', marginTop: '2px', fontWeight: 600 }}
                          title={`Enviado a ${a.emailEnviadoA || a.aprobadorEmail || ''}`}
                        >
                          <i className="fa-solid fa-envelope-circle-check"></i> Correo enviado
                        </div>
                      ) : a.emailError ? (
                        <div
                          style={{ fontSize: '0.72rem', color: '#b45309', marginTop: '2px', fontWeight: 600 }}
                          title={a.emailError}
                        >
                          <i className="fa-solid fa-triangle-exclamation"></i> Error de correo
                        </div>
                      ) : null}
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                        {hasAnyPhoto ? (
                          <span className="mq-badge badge-toalla">Con Foto</span>
                        ) : (
                          <span className="mq-badge badge-cancelado" style={{ textDecoration: 'none' }}>Física</span>
                        )}
                        {isApproved ? (
                          <span className="mq-badge badge-cumplido">Aprobada</span>
                        ) : isRejected ? (
                          <span className="mq-badge badge-prioridad">Corrección</span>
                        ) : (
                          <span className="mq-badge badge-pendiente">Pendiente de Firma</span>
                        )}
                      </div>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '5px', justifyContent: 'center', flexWrap: 'wrap' }}>
                        {!isApproved && (
                          <>
                            <button
                              type="button"
                              className="mq-btn mq-btn-sm mq-btn-indigo"
                              onClick={() => setSigningItem(a)}
                              title="Firmar aquí directamente"
                            >
                              <i className="fa-solid fa-pen-nib"></i> Firmar
                            </button>
                            <button
                              type="button"
                              className="mq-btn mq-btn-sm"
                              disabled={sendingEmailId === a.id}
                              onClick={() => handleResendEmail(a)}
                              title={
                                a.emailEnviado
                                  ? `Reenviar correo de aprobación a ${a.emailEnviadoA || a.aprobadorEmail || a.nombre}`
                                  : `Enviar correo de aprobación a ${a.aprobadorEmail || a.nombre}`
                              }
                            >
                              <i
                                className={`fa-solid ${sendingEmailId === a.id ? 'fa-spinner fa-spin' : 'fa-paper-plane'}`}
                                style={{ color: '#0284c7' }}
                              ></i>{' '}
                              {sendingEmailId === a.id ? 'Enviando...' : a.emailEnviado ? 'Reenviar' : 'Enviar Correo'}
                            </button>
                            <button
                              type="button"
                              className="mq-btn mq-btn-sm"
                              onClick={() => handleCopyVentasLink(a)}
                              title="Copiar enlace ligero para que Ventas revise y apruebe desde su PC o celular"
                            >
                              <i className={`fa-solid ${copiedLinkId === a.id ? 'fa-check' : 'fa-link'}`} style={{ color: '#0f766e' }}></i>{' '}
                              {copiedLinkId === a.id ? 'Copiado' : 'Enlace'}
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          className="mq-btn mq-btn-sm mq-btn-success"
                          disabled={downloadingId === a.id}
                          onClick={() => handleDownloadPdf(a)}
                          title="Descargar formato diligenciado en PDF"
                        >
                          <i className="fa-solid fa-file-pdf"></i> {downloadingId === a.id ? '...' : 'PDF'}
                        </button>
                        <button type="button" className="mq-btn mq-btn-sm mq-btn-teal" onClick={() => setViewRecord(a)}>
                          <i className="fa-solid fa-eye"></i> Ver
                        </button>
                        <button type="button" className="mq-btn mq-btn-sm mq-btn-danger" onClick={() => handleDelete(a)}>
                          <i className="fa-solid fa-trash"></i>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={5} style={{ padding: '24px' }}>
                  <div className="mq-empty-state">
                    <i className="fa-solid fa-stamp" style={{ fontSize: '1.5rem', color: '#475569' }}></i>
                    <div style={{ fontWeight: 700, color: '#0f172a' }}>
                      {search.trim()
                        ? 'No se encontraron aprobaciones con esa búsqueda'
                        : 'No hay aprobaciones registradas aún'}
                    </div>
                    <div style={{ fontSize: '0.84rem', color: '#475569' }}>
                      {search.trim()
                        ? 'Intenta con otro consecutivo, referencia o nombre.'
                        : 'Puedes descargar el formato oficial en blanco en PDF o registrar una nueva aprobación digital.'}
                    </div>
                    {search.trim() && (
                      <button type="button" className="mq-btn mq-btn-primary mq-btn-sm" onClick={() => setSearch('')}>
                        <i className="fa-solid fa-rotate-left"></i> Limpiar búsqueda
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
        itemLabel="aprobaciones"
      />

      {/* Printable Official Format Modal */}
      {viewRecord && (() => {
        const viewItems = getAprobacionItems(viewRecord, resolveRecordMedida(viewRecord));
        const isMulti = viewItems.length > 1;
        return (
          <div className="mq-modal-overlay aprobacion-print-overlay">
            <div className="mq-modal-content printable-aprobacion-root" style={{ maxWidth: '720px' }}>
              <div className="mq-modal-header no-print">
                <h3>Formato de Aprobación — {viewRecord.consecutivo}</h3>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {!viewRecord.firma && viewRecord.estadoAprobacion !== 'Aprobada' && (
                    <button
                      type="button"
                      className="mq-btn mq-btn-indigo mq-btn-sm"
                      onClick={() => setSigningItem(viewRecord)}
                    >
                      <i className="fa-solid fa-pen-nib"></i> Firmar Ahora
                    </button>
                  )}
                  <button
                    type="button"
                    className="mq-btn mq-btn-success mq-btn-sm"
                    disabled={downloadingId === viewRecord.id}
                    onClick={() => handleDownloadPdf(viewRecord)}
                  >
                    <i className="fa-solid fa-file-pdf"></i>{' '}
                    {downloadingId === viewRecord.id ? 'Generando...' : 'Descargar PDF'}
                  </button>
                  <button type="button" className="mq-btn mq-btn-primary mq-btn-sm" onClick={() => window.print()}>
                    <i className="fa-solid fa-print"></i> Imprimir
                  </button>
                  <button type="button" className="mq-btn mq-btn-sm" onClick={() => setViewRecord(null)}>✕</button>
                </div>
              </div>

              <div className="aprobacion-sheet">
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    borderBottom: '1px solid #e5e7eb',
                    paddingBottom: '12px',
                    marginBottom: '16px',
                    gap: '16px',
                    flexWrap: 'wrap',
                  }}
                >
                  <img src="/img/logo-contexsas.png?v=3" alt="Compañía Nacional de Textiles S.A.S." style={{ width: '132px', height: 'auto', objectFit: 'contain' }} />
                  <div style={{ textAlign: 'right', fontSize: '0.88rem', color: '#1f2937' }}>
                    <div>
                      <strong>Fecha Aprobación:</strong> {formatLongDateCO(viewRecord.fecha)}
                    </div>
                    <div style={{ fontSize: '0.8rem', color: '#6b7280', marginTop: '2px' }}>
                      <strong>Consecutivo:</strong> {viewRecord.consecutivo}
                    </div>
                  </div>
                </div>

                <h2
                  style={{
                    textAlign: 'center',
                    fontSize: '1.14rem',
                    fontWeight: 800,
                    color: '#111827',
                    margin: '0 0 16px 0',
                    letterSpacing: '0.01em',
                  }}
                >
                  {isMulti ? 'ACTA DE APROBACIÓN DE MARQUILLAS' : 'ACTA DE APROBACIÓN DE MARQUILLA'}
                </h2>

                {/* Datos de Quien Aprueba */}
                <div style={{ marginBottom: '16px' }}>
                  <div
                    style={{
                      fontSize: '0.92rem',
                      fontWeight: 700,
                      color: '#1f2937',
                      borderBottom: '1px solid #e5e7eb',
                      paddingBottom: '4px',
                      marginBottom: '10px',
                    }}
                  >
                    Datos de Quien Aprueba
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px 24px', fontSize: '0.88rem' }}>
                    <div>
                      <div style={{ fontWeight: 700, color: '#374151', fontSize: '0.78rem' }}>Nombre Completo</div>
                      <div style={{ color: '#111827', marginTop: '2px' }}>{viewRecord.nombre}</div>
                    </div>
                    <div>
                      <div style={{ fontWeight: 700, color: '#374151', fontSize: '0.78rem' }}>Cargo</div>
                      <div style={{ color: '#111827', marginTop: '2px' }}>{viewRecord.cargo}</div>
                    </div>
                  </div>
                </div>

                {/* Datos de la(s) Marquilla(s) */}
                <div style={{ marginBottom: '16px' }}>
                  <div
                    style={{
                      fontSize: '0.92rem',
                      fontWeight: 700,
                      color: '#1f2937',
                      borderBottom: '1px solid #e5e7eb',
                      paddingBottom: '4px',
                      marginBottom: '8px',
                    }}
                  >
                    {isMulti ? `Datos de las Marquillas (${viewItems.length})` : 'Datos de la Marquilla'}
                  </div>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.88rem' }}>
                    <thead>
                      <tr style={{ background: '#f3f4f6', borderBottom: '2px solid #e5e7eb', textAlign: 'left' }}>
                        <th style={{ padding: '7px 10px', fontSize: '0.78rem', color: '#4b5563', width: '68%' }}>Referencia / Marquilla</th>
                        <th style={{ padding: '7px 10px', fontSize: '0.78rem', color: '#4b5563', width: '32%' }}>Medida</th>
                      </tr>
                    </thead>
                    <tbody>
                      {viewItems.map((it, idx) => (
                        <tr key={idx} style={{ borderBottom: '1px solid #e5e7eb' }}>
                          <td style={{ padding: '7px 10px', color: '#1f2937' }}>{it.referencia}</td>
                          <td style={{ padding: '7px 10px', color: '#1f2937' }}>{it.medida || '---'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Muestra(s) */}
                <div style={{ marginBottom: '14px' }}>
                  <div
                    style={{
                      fontSize: '0.92rem',
                      fontWeight: 700,
                      color: '#1f2937',
                      borderBottom: '1px solid #e5e7eb',
                      paddingBottom: '4px',
                      marginBottom: '8px',
                    }}
                  >
                    {isMulti ? 'Muestras de las Marquillas' : 'Muestra de la Marquilla'}
                  </div>
                  {!isMulti ? (
                    <div className="aprobacion-sample-box">
                      {viewItems[0]?.imagenMuestra ? (
                        <img
                          src={viewItems[0].imagenMuestra}
                          alt="Muestra de marquilla"
                          style={{ maxHeight: '190px', maxWidth: '100%', objectFit: 'contain' }}
                        />
                      ) : (
                        <div style={{ textAlign: 'center' }}>
                          <div style={{ color: '#6b7280', fontWeight: 700, fontSize: '0.88rem', letterSpacing: '0.04em' }}>
                            ESPACIO PARA PEGAR LA MARQUILLA
                          </div>
                          <div style={{ color: '#9ca3af', fontSize: '0.76rem', marginTop: '4px' }}>
                            Adherir la muestra física verificada antes de autorizar producción
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                      {viewItems.map((it, idx) => (
                        <div
                          key={idx}
                          style={{
                            border: '1px dashed #cbd5e1',
                            borderRadius: '6px',
                            padding: '10px',
                            background: '#fafafa',
                            minHeight: '115px',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '6px',
                          }}
                        >
                          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            {it.imagenMuestra ? (
                              <img
                                src={it.imagenMuestra}
                                alt={it.referencia}
                                style={{ maxHeight: '95px', maxWidth: '100%', objectFit: 'contain' }}
                              />
                            ) : (
                              <span style={{ color: '#9ca3af', fontSize: '0.75rem', fontWeight: 700 }}>
                                ESPACIO MUESTRA FÍSICA
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: '0.73rem', fontWeight: 700, color: '#374151', textAlign: 'center' }}>
                            {it.referencia} {it.medida ? `(${it.medida})` : ''}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {viewRecord.observacion && (
                  <div style={{ marginBottom: '12px' }}>
                    <div
                      style={{
                        fontSize: '0.92rem',
                        fontWeight: 700,
                        color: '#1f2937',
                        borderBottom: '1px solid #e5e7eb',
                        paddingBottom: '4px',
                        marginBottom: '6px',
                      }}
                    >
                      Observaciones
                    </div>
                    <p style={{ fontSize: '0.84rem', color: '#1f2937', margin: 0 }}>{cleanNoteText(viewRecord.observacion)}</p>
                  </div>
                )}

                <div style={{ fontSize: '0.84rem', lineHeight: 1.48, color: '#1f2937', marginBottom: '20px' }}>
                  <p style={{ margin: '0 0 8px 0' }}>{DECLARACION_OFICIAL}</p>
                  <p style={{ margin: 0 }}>{DECLARACION_AUTORIZACION}</p>
                </div>

                <div style={{ maxWidth: '280px', margin: '18px auto 0 auto', textAlign: 'center' }}>
                  <div style={{ height: '58px', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', marginBottom: '4px' }}>
                    {viewRecord.firma && (
                      <img src={viewRecord.firma} alt="Firma" style={{ maxHeight: '54px', maxWidth: '100%', objectFit: 'contain' }} />
                    )}
                  </div>
                  <div style={{ borderTop: '1px solid #111827', paddingTop: '6px', fontSize: '0.84rem', color: '#1f2937' }}>
                    <div style={{ fontWeight: 700 }}>Revisado y Aprobado por:</div>
                    <div>{viewRecord.nombre}</div>
                    <div style={{ fontSize: '0.76rem', color: '#6b7280' }}>{viewRecord.cargo}</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Fullscreen Signature Modal */}
      {signingItem && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 3200,
            background: '#ffffff',
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '12px',
              padding: '14px 22px',
              borderBottom: '1px solid #cbd5e1',
              background: '#f8fafc',
            }}
          >
            <div>
              <div style={{ fontWeight: 800, fontSize: '1.05rem', color: '#0f172a' }}>
                <i className="fa-solid fa-pen-nib" style={{ color: '#0f766e', marginRight: '8px' }}></i>
                Firma de Aprobación — {signingItem.consecutivo} ({signingItem.marquillaReferencia})
              </div>
              <div style={{ fontSize: '0.84rem', color: '#475569', marginTop: '2px' }}>
                Aprueba: <strong>{signingItem.nombre}</strong> ({signingItem.cargo}) • Firme en el área blanca
              </div>
            </div>

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button type="button" className="mq-btn" onClick={() => sigRef.current?.clear()} disabled={savingFirma}>
                <i className="fa-solid fa-eraser"></i> Limpiar
              </button>
              <button type="button" className="mq-btn" onClick={() => setSigningItem(null)} disabled={savingFirma}>
                Cancelar
              </button>
              <button type="button" className="mq-btn mq-btn-success" onClick={handleSaveFirma} disabled={savingFirma}>
                <i className="fa-solid fa-check"></i> {savingFirma ? 'Guardando...' : 'Guardar Firma'}
              </button>
            </div>
          </div>

          <div
            ref={sigWrapRef}
            style={{
              flex: 1,
              position: 'relative',
              margin: '16px',
              border: '2px dashed #94a3b8',
              borderRadius: '14px',
              background: '#ffffff',
              overflow: 'hidden',
            }}
          >
            <SignatureCanvas
              ref={sigRef}
              penColor="#111827"
              minWidth={2}
              maxWidth={4}
              clearOnResize={false}
              canvasProps={{
                width: sigSize.width,
                height: sigSize.height,
                style: {
                  display: 'block',
                  width: `${sigSize.width}px`,
                  height: `${sigSize.height}px`,
                  cursor: 'crosshair',
                },
              }}
            />
            <div
              style={{
                position: 'absolute',
                left: '10%',
                right: '10%',
                bottom: '18%',
                borderBottom: '1px solid #cbd5e1',
                pointerEvents: 'none',
                textAlign: 'center',
              }}
            >
              <span
                style={{
                  position: 'relative',
                  top: '20px',
                  fontSize: '0.8rem',
                  color: '#64748b',
                  background: 'white',
                  padding: '0 8px',
                }}
              >
                Firme sobre la línea — {signingItem.nombre}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
