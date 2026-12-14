"use client";
import React, { useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import { onAuthStateChanged, signInWithEmailAndPassword } from 'firebase/auth';
import { addDoc, collection, doc, getDocs, query, serverTimestamp, updateDoc, where } from 'firebase/firestore';
import SignatureCanvas from 'react-signature-canvas';
import { auth, db } from '@/lib/firebase';
import { MarquillaAprobacion } from '@/app/dashboard/marquillas/types';
import {
  DECLARACION_AUTORIZACION,
  DECLARACION_OFICIAL,
  downloadAprobacionMarquillaPdf,
  formatLongDateCO,
  getAprobacionItems,
} from '@/app/dashboard/marquillas/aprobacionPdf';
import { cleanNoteText, getLocalTodayStr, normalizeMedida } from '@/app/dashboard/marquillas/utils';

export default function AprobarMarquillaVentasPage() {
  const params = useParams();
  const token = typeof params?.token === 'string' ? params.token : '';

  const [authReady, setAuthReady] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);

  const [loading, setLoading] = useState(true);
  const [record, setRecord] = useState<MarquillaAprobacion | null>(null);
  const [notFound, setNotFound] = useState(false);

  const [showRejectBox, setShowRejectBox] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [zoomPhoto, setZoomPhoto] = useState<string | null>(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const sigRef = useRef<SignatureCanvas | null>(null);
  const sigWrapRef = useRef<HTMLDivElement | null>(null);
  const [sigWidth, setSigWidth] = useState(460);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setUserEmail(fbUser?.email || null);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!authReady || !userEmail || !token) return;
    let active = true;
    const loadApproval = async () => {
      setLoading(true);
      try {
        const q = query(collection(db, 'marquillas_aprobaciones'), where('approvalToken', '==', token));
        const snap = await getDocs(q);
        if (!active) return;
        if (snap.empty) {
          setNotFound(true);
          setRecord(null);
        } else {
          const d = snap.docs[0];
          setRecord({ id: d.id, ...(d.data() as Omit<MarquillaAprobacion, 'id'>) });
          setNotFound(false);
        }
      } catch (err) {
        console.error('Error cargando aprobación:', err);
        setNotFound(true);
      } finally {
        if (active) setLoading(false);
      }
    };
    loadApproval();
    return () => {
      active = false;
    };
  }, [authReady, userEmail, token]);

  useEffect(() => {
    const sync = () => {
      if (sigWrapRef.current) {
        const w = Math.floor(sigWrapRef.current.clientWidth);
        if (w > 120) setSigWidth(w);
      }
    };
    sync();
    window.addEventListener('resize', sync);
    return () => window.removeEventListener('resize', sync);
  }, [record, loading]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    setLoggingIn(true);
    try {
      await signInWithEmailAndPassword(auth, loginEmail.trim(), loginPass);
    } catch {
      setLoginError('Correo o contraseña incorrectos.');
    } finally {
      setLoggingIn(false);
    }
  };

  const handleApprove = async () => {
    if (!record) return;
    let firmaData: string | null = null;
    if (sigRef.current && !sigRef.current.isEmpty()) {
      try {
        firmaData = sigRef.current.getTrimmedCanvas().toDataURL('image/png');
      } catch {
        firmaData = sigRef.current.getCanvas().toDataURL('image/png');
      }
    }

    setSubmitting(true);
    try {
      const today = getLocalTodayStr();
      await updateDoc(doc(db, 'marquillas_aprobaciones', record.id), {
        firma: firmaData,
        estadoAprobacion: 'Aprobada',
        fechaAprobacion: today,
        motivoRechazo: '',
      });

      // Registrar en catálogo si alguna marquilla aprobada aún no existe
      const recItems = getAprobacionItems(record);
      for (const it of recItems) {
        if (!it.referencia.trim()) continue;
        const qRef = query(
          collection(db, 'marquillas_referencias'),
          where('referencia', '==', it.referencia.trim().toUpperCase())
        );
        const snap = await getDocs(qRef).catch(() => null);
        if (snap && snap.empty) {
          await addDoc(collection(db, 'marquillas_referencias'), {
            referencia: it.referencia.trim().toUpperCase(),
            area: 'Toalla',
            medida: normalizeMedida(it.medida),
            presentacion: 'Cortadas',
            codigoSiesa: '',
            composicion: '',
            observacion: `Aprobada por ${record.nombre} (${record.consecutivo})`,
            creadoPor: record.nombre,
            createdAt: serverTimestamp(),
          }).catch(() => {});
        }
      }

      setRecord({
        ...record,
        firma: firmaData,
        estadoAprobacion: 'Aprobada',
        fechaAprobacion: today,
        motivoRechazo: '',
      });
    } catch (err: any) {
      alert('Error aprobando marquilla: ' + (err.message || 'Error'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!record || !rejectReason.trim()) return;
    setSubmitting(true);
    try {
      const cleanReason = cleanNoteText(rejectReason);
      await updateDoc(doc(db, 'marquillas_aprobaciones', record.id), {
        estadoAprobacion: 'Rechazada',
        motivoRechazo: cleanReason,
      });
      setRecord({
        ...record,
        estadoAprobacion: 'Rechazada',
        motivoRechazo: cleanReason,
      });
      setShowRejectBox(false);
      setRejectReason('');
    } catch (err: any) {
      alert('Error enviando corrección: ' + (err.message || 'Error'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!record) return;
    setDownloadingPdf(true);
    try {
      await downloadAprobacionMarquillaPdf(record);
    } catch (err: any) {
      alert('Error generando PDF: ' + (err.message || 'Error'));
    } finally {
      setDownloadingPdf(false);
    }
  };

  const pageShellStyle: React.CSSProperties = {
    minHeight: '100vh',
    background: '#f1f5f9',
    padding: '24px 16px 48px 16px',
    fontFamily: 'system-ui, -apple-system, sans-serif',
    color: '#0f172a',
  };

  const cardStyle: React.CSSProperties = {
    maxWidth: '680px',
    margin: '0 auto',
    background: '#ffffff',
    borderRadius: '16px',
    border: '1px solid #e2e8f0',
    boxShadow: '0 10px 30px rgba(15, 23, 42, 0.08)',
    overflow: 'hidden',
  };

  return (
    <div style={pageShellStyle}>
      <div style={cardStyle}>
        {/* Compact Contex Brand Header */}
        <div
          style={{
            background: '#2F2D2E',
            padding: '16px 22px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
            flexWrap: 'wrap',
          }}
        >
          <img
            src="/img/logo-contexsas-white.png"
            alt="Compañía Nacional de Textiles S.A.S."
            style={{ height: '42px', width: 'auto', objectFit: 'contain' }}
          />
          <span
            style={{
              background: 'rgba(207, 225, 20, 0.18)',
              color: '#CFE114',
              fontSize: '0.76rem',
              fontWeight: 700,
              padding: '5px 11px',
              borderRadius: '999px',
            }}
          >
            Aprobación Rápida • Ventas
          </span>
        </div>

        <div style={{ padding: '24px' }}>
          {!authReady ? (
            <div style={{ textAlign: 'center', padding: '36px 12px', color: '#475569' }}>
              Verificando sesión...
            </div>
          ) : !userEmail ? (
            <form onSubmit={handleLogin} style={{ maxWidth: '380px', margin: '12px auto' }}>
              <h2 style={{ margin: '0 0 6px 0', fontSize: '1.15rem', color: '#0f172a' }}>
                Inicia sesión para aprobar
              </h2>
              <p style={{ margin: '0 0 18px 0', fontSize: '0.86rem', color: '#475569' }}>
                Ingresa con tu cuenta corporativa para revisar y aprobar esta marquilla.
              </p>
              <div style={{ marginBottom: '12px' }}>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                  Correo corporativo
                </label>
                <input
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="ejemplo@contexsas.com"
                  style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.9rem' }}
                />
              </div>
              <div style={{ marginBottom: '14px' }}>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                  Contraseña
                </label>
                <input
                  type="password"
                  required
                  value={loginPass}
                  onChange={(e) => setLoginPass(e.target.value)}
                  style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.9rem' }}
                />
              </div>
              {loginError && (
                <div style={{ color: '#dc2626', fontSize: '0.82rem', marginBottom: '12px', fontWeight: 600 }}>
                  {loginError}
                </div>
              )}
              <button
                type="submit"
                disabled={loggingIn}
                style={{
                  width: '100%',
                  padding: '11px',
                  borderRadius: '10px',
                  border: 'none',
                  background: '#0f766e',
                  color: 'white',
                  fontWeight: 700,
                  fontSize: '0.92rem',
                  cursor: 'pointer',
                }}
              >
                {loggingIn ? 'Ingresando...' : 'Ingresar y revisar marquilla'}
              </button>
            </form>
          ) : loading ? (
            <div style={{ textAlign: 'center', padding: '36px 12px', color: '#475569' }}>
              Cargando solicitud de aprobación...
            </div>
          ) : notFound || !record ? (
            <div style={{ textAlign: 'center', padding: '36px 12px' }}>
              <h3 style={{ margin: '0 0 8px 0', color: '#0f172a' }}>Enlace no encontrado</h3>
              <p style={{ margin: 0, fontSize: '0.88rem', color: '#475569' }}>
                Esta solicitud de aprobación no existe o fue eliminada.
              </p>
            </div>
          ) : (() => {
            const recItems = getAprobacionItems(record);
            const isApproved = Boolean(record.firma) || record.estadoAprobacion === 'Aprobada';
            const isRejected = record.estadoAprobacion === 'Rechazada' && !isApproved;

            return (
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '10px', marginBottom: '18px' }}>
                  <div>
                    <div style={{ fontSize: '0.76rem', fontWeight: 700, color: '#0f766e', textTransform: 'uppercase' }}>
                      {record.consecutivo} • {formatLongDateCO(record.fecha)}
                    </div>
                    <h1 style={{ margin: '4px 0 0 0', fontSize: '1.25rem', fontWeight: 800, color: '#0f172a' }}>
                      {recItems.length > 1
                        ? `Revisión de ${recItems.length} Marquillas`
                        : `Revisión: ${recItems[0]?.referencia || record.marquillaReferencia}`}
                    </h1>
                    <div style={{ fontSize: '0.84rem', color: '#475569', marginTop: '3px' }}>
                      Aprobador asignado: <strong>{record.nombre}</strong> ({record.cargo})
                    </div>
                  </div>
                  <span
                    style={{
                      padding: '6px 12px',
                      borderRadius: '999px',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      background: isApproved ? '#d1fae5' : isRejected ? '#fee2e2' : '#fef3c7',
                      color: isApproved ? '#065f46' : isRejected ? '#991b1b' : '#92400e',
                    }}
                  >
                    {isApproved ? 'Aprobada' : isRejected ? 'Corrección Solicitada' : 'Pendiente de Aprobación'}
                  </span>
                </div>

                {/* Marquillas cards */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '18px' }}>
                  {recItems.map((it, idx) => (
                    <div
                      key={idx}
                      style={{
                        border: '1px solid #cbd5e1',
                        borderRadius: '12px',
                        padding: '14px',
                        background: '#f8fafc',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: it.imagenMuestra ? '10px' : 0 }}>
                        <div style={{ fontWeight: 800, fontSize: '0.98rem', color: '#0f172a' }}>
                          {recItems.length > 1 ? `${idx + 1}. ` : ''}
                          {it.referencia}
                        </div>
                        <span
                          style={{
                            fontSize: '0.8rem',
                            fontWeight: 700,
                            color: '#0f766e',
                            background: '#e6f4f1',
                            padding: '3px 9px',
                            borderRadius: '6px',
                          }}
                        >
                          Medida: {it.medida || 'N/A'}
                        </span>
                      </div>
                      {it.imagenMuestra ? (
                        <div
                          onClick={() => setZoomPhoto(it.imagenMuestra || null)}
                          style={{
                            background: '#ffffff',
                            border: '1px dashed #cbd5e1',
                            borderRadius: '8px',
                            padding: '10px',
                            textAlign: 'center',
                            cursor: 'zoom-in',
                          }}
                          title="Clic para ampliar la imagen"
                        >
                          <img
                            src={it.imagenMuestra}
                            alt={it.referencia}
                            style={{ maxHeight: '220px', maxWidth: '100%', objectFit: 'contain' }}
                          />
                          <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '4px' }}>
                            Toca la imagen para ampliar
                          </div>
                        </div>
                      ) : (
                        <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '6px', fontStyle: 'italic' }}>
                          Muestra física (sin fotografía adjunta)
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {record.observacion && (
                  <div style={{ fontSize: '0.84rem', color: '#334155', marginBottom: '14px', padding: '10px 12px', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                    <strong>Observación:</strong> {cleanNoteText(record.observacion)}
                  </div>
                )}

                <div style={{ fontSize: '0.82rem', color: '#334155', lineHeight: 1.5, background: '#f8fafc', borderLeft: '3px solid #0f766e', padding: '10px 14px', borderRadius: '6px', marginBottom: '20px' }}>
                  <div>{DECLARACION_OFICIAL}</div>
                  <div style={{ marginTop: '6px' }}>{DECLARACION_AUTORIZACION}</div>
                </div>

                {isApproved ? (
                  <div style={{ textAlign: 'center', padding: '18px', background: '#ecfdf5', border: '1px solid #6ee7b7', borderRadius: '12px' }}>
                    <div style={{ fontWeight: 800, color: '#065f46', fontSize: '1rem', marginBottom: '6px' }}>
                      Marquilla aprobada correctamente
                    </div>
                    {record.firma && (
                      <div style={{ margin: '10px 0' }}>
                        <img src={record.firma} alt="Firma" style={{ maxHeight: '72px', objectFit: 'contain' }} />
                      </div>
                    )}
                    <div style={{ fontSize: '0.82rem', color: '#047857', marginBottom: '14px' }}>
                      Aprobada por <strong>{record.nombre}</strong>
                      {record.fechaAprobacion ? ` el ${formatLongDateCO(record.fechaAprobacion)}` : ''}
                    </div>
                    <button
                      type="button"
                      disabled={downloadingPdf}
                      onClick={handleDownloadPdf}
                      style={{
                        padding: '10px 18px',
                        borderRadius: '9px',
                        border: 'none',
                        background: '#0f766e',
                        color: 'white',
                        fontWeight: 700,
                        cursor: 'pointer',
                        fontSize: '0.88rem',
                      }}
                    >
                      {downloadingPdf ? 'Generando PDF...' : 'Descargar Acta de Aprobación (PDF)'}
                    </button>
                  </div>
                ) : (
                  <div>
                    {isRejected && record.motivoRechazo && (
                      <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', padding: '10px 14px', borderRadius: '10px', marginBottom: '16px', fontSize: '0.84rem' }}>
                        <strong>Corrección enviada previamente:</strong> {record.motivoRechazo}
                      </div>
                    )}

                    {/* Optional quick signature pad */}
                    <div style={{ marginBottom: '16px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                        <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#334155' }}>
                          Firma digital (opcional — puedes firmar o aprobar en 1 clic)
                        </span>
                        <button
                          type="button"
                          onClick={() => sigRef.current?.clear()}
                          style={{ background: 'none', border: '1px solid #cbd5e1', borderRadius: '6px', padding: '3px 8px', fontSize: '0.76rem', cursor: 'pointer', color: '#475569' }}
                        >
                          Limpiar
                        </button>
                      </div>
                      <div
                        ref={sigWrapRef}
                        style={{ border: '2px dashed #cbd5e1', borderRadius: '10px', background: '#ffffff', overflow: 'hidden' }}
                      >
                        <SignatureCanvas
                          ref={sigRef}
                          penColor="#111827"
                          minWidth={1.8}
                          maxWidth={3.4}
                          clearOnResize={false}
                          canvasProps={{
                            width: sigWidth,
                            height: 150,
                            style: { display: 'block', width: `${sigWidth}px`, height: '150px', cursor: 'crosshair' },
                          }}
                        />
                      </div>
                    </div>

                    {showRejectBox ? (
                      <form onSubmit={handleRequestCorrection} style={{ background: '#fff5f5', border: '1px solid #fecaca', borderRadius: '10px', padding: '14px' }}>
                        <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#991b1b', marginBottom: '6px' }}>
                          ¿Qué corrección requiere la marquilla?
                        </label>
                        <textarea
                          rows={3}
                          required
                          value={rejectReason}
                          onChange={(e) => setRejectReason(e.target.value)}
                          placeholder="Ej: Ajustar medida a 70x140 o corregir texto de composición..."
                          style={{ width: '100%', padding: '9px 11px', borderRadius: '8px', border: '1px solid #fca5a5', fontSize: '0.86rem', marginBottom: '10px' }}
                        />
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                          <button
                            type="button"
                            onClick={() => setShowRejectBox(false)}
                            style={{ padding: '8px 14px', borderRadius: '8px', border: '1px solid #cbd5e1', background: 'white', cursor: 'pointer', fontWeight: 600 }}
                          >
                            Cancelar
                          </button>
                          <button
                            type="submit"
                            disabled={submitting}
                            style={{ padding: '8px 16px', borderRadius: '8px', border: 'none', background: '#dc2626', color: 'white', cursor: 'pointer', fontWeight: 700 }}
                          >
                            {submitting ? 'Enviando...' : 'Enviar Corrección'}
                          </button>
                        </div>
                      </form>
                    ) : (
                      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={handleApprove}
                          style={{
                            flex: 2,
                            minWidth: '200px',
                            padding: '13px 18px',
                            borderRadius: '10px',
                            border: 'none',
                            background: '#059669',
                            color: 'white',
                            fontWeight: 800,
                            fontSize: '0.96rem',
                            cursor: 'pointer',
                          }}
                        >
                          {submitting
                            ? 'Guardando aprobación...'
                            : recItems.length > 1
                              ? `Aprobar ${recItems.length} Marquillas`
                              : 'Aprobar Marquilla'}
                        </button>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => setShowRejectBox(true)}
                          style={{
                            flex: 1,
                            minWidth: '150px',
                            padding: '13px 16px',
                            borderRadius: '10px',
                            border: '1px solid #fca5a5',
                            background: '#fef2f2',
                            color: '#b91c1c',
                            fontWeight: 700,
                            fontSize: '0.88rem',
                            cursor: 'pointer',
                          }}
                        >
                          Solicitar Corrección
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      </div>

      {/* Lightbox photo zoom */}
      {zoomPhoto && (
        <div
          onClick={() => setZoomPhoto(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.85)',
            zIndex: 4000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
            cursor: 'zoom-out',
          }}
        >
          <img
            src={zoomPhoto}
            alt="Vista ampliada"
            style={{ maxWidth: '94vw', maxHeight: '90vh', borderRadius: '10px', background: 'white', padding: '8px' }}
          />
        </div>
      )}
    </div>
  );
}

