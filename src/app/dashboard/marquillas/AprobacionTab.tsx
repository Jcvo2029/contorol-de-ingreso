"use client";
import React, { useState, useRef, useEffect, useMemo } from 'react';
import { addDoc, collection, deleteDoc, doc, serverTimestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import SignatureCanvas from 'react-signature-canvas';
import PaginationBar from './PaginationBar';
import { MarquillaAprobacion } from './types';

interface Props {
  aprobaciones: MarquillaAprobacion[];
  userName: string;
}

const DECLARACION_OFICIAL =
  'Se deja constancia de que la marquilla fue revisada y su contenido fue verificado, validando que la información registrada corresponde a los requisitos establecidos para su aprobación.';

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

async function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 900;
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
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = reject;
      img.src = String(reader.result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export default function AprobacionTab({ aprobaciones, userName }: Props) {
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);

  useEffect(() => {
    setPage(1);
  }, [search]);

  // Form fields
  const [nombre, setNombre] = useState('');
  const [cargo, setCargo] = useState('');
  const [fecha, setFecha] = useState(todayStr());
  const [marquillaReferencia, setMarquillaReferencia] = useState('');
  const [pedido, setPedido] = useState('');
  const [imagenMuestra, setImagenMuestra] = useState<string | null>(null);
  const [observacion, setObservacion] = useState('');

  // Signature canvas
  const sigRef = useRef<SignatureCanvas | null>(null);
  const sigWrapRef = useRef<HTMLDivElement | null>(null);
  const [sigWidth, setSigWidth] = useState(520);

  // Printable view modal
  const [viewRecord, setViewRecord] = useState<MarquillaAprobacion | null>(null);

  useEffect(() => {
    if (!showForm) return;
    const sync = () => {
      if (sigWrapRef.current) {
        const w = Math.floor(sigWrapRef.current.clientWidth);
        if (w > 120) setSigWidth(w);
      }
    };
    sync();
    window.addEventListener('resize', sync);
    return () => window.removeEventListener('resize', sync);
  }, [showForm]);

  const handleSamplePhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file);
      setImagenMuestra(dataUrl);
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

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nombre.trim() || !cargo.trim() || !marquillaReferencia.trim()) {
      alert('Completa Nombre, Cargo y Referencia de la Marquilla.');
      return;
    }

    let firmaData: string | null = null;
    if (sigRef.current && !sigRef.current.isEmpty()) {
      try {
        firmaData = sigRef.current.getTrimmedCanvas().toDataURL('image/png');
      } catch {
        firmaData = sigRef.current.getCanvas().toDataURL('image/png');
      }
    }

    setSaving(true);
    try {
      const consecutivo = generateConsecutivo();
      await addDoc(collection(db, 'marquillas_aprobaciones'), {
        consecutivo,
        nombre: nombre.trim(),
        cargo: cargo.trim(),
        fecha: fecha || todayStr(),
        marquillaReferencia: marquillaReferencia.trim().toUpperCase(),
        pedido: pedido.trim(),
        imagenMuestra: imagenMuestra || null,
        firma: firmaData,
        observacion: observacion.trim(),
        creadoPor: userName,
        createdAt: serverTimestamp(),
      });

      setNombre('');
      setCargo('');
      setMarquillaReferencia('');
      setPedido('');
      setImagenMuestra(null);
      setObservacion('');
      sigRef.current?.clear();
      setShowForm(false);
    } catch (err: any) {
      alert('Error guardando aprobación: ' + (err.message || 'Error'));
    } finally {
      setSaving(false);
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

  const filtered = aprobaciones.filter((a) => {
    const q = search.toLowerCase().trim();
    if (!q) return true;
    return (
      (a.consecutivo || '').toLowerCase().includes(q) ||
      (a.nombre || '').toLowerCase().includes(q) ||
      (a.cargo || '').toLowerCase().includes(q) ||
      (a.marquillaReferencia || '').toLowerCase().includes(q) ||
      (a.pedido || '').toLowerCase().includes(q)
    );
  });

  const paginated = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page, pageSize]);

  return (
    <div className="mq-card">
      <div className="mq-card-header">
        <h3>
          <i className="fa-solid fa-stamp" style={{ color: '#209D88' }}></i>
          Aprobación de Marquillas (Digital e Imprimible)
        </h3>
        <button type="button" className="mq-btn mq-btn-primary" onClick={() => setShowForm((v) => !v)}>
          <i className={`fa-solid ${showForm ? 'fa-xmark' : 'fa-plus'}`}></i>
          {showForm ? 'Cancelar' : 'Nueva Aprobación de Marquilla'}
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleSave} className="mq-form-box">
          <div className="mq-form-grid">
            <div className="mq-field">
              <label>Nombre de quien Aprueba *</label>
              <input type="text" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Nombre completo" required />
            </div>
            <div className="mq-field">
              <label>Cargo *</label>
              <input type="text" value={cargo} onChange={(e) => setCargo(e.target.value)} placeholder="Ej: Coordinadora de Calidad" required />
            </div>
            <div className="mq-field">
              <label>Fecha *</label>
              <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} required />
            </div>
            <div className="mq-field">
              <label>Referencia / Marquilla *</label>
              <input type="text" value={marquillaReferencia} onChange={(e) => setMarquillaReferencia(e.target.value)} placeholder="Ej: TELARY 70X140" required />
            </div>
            <div className="mq-field">
              <label>Pedido / Cliente (Opcional)</label>
              <input type="text" value={pedido} onChange={(e) => setPedido(e.target.value)} placeholder="Ej: 3493 / LINEA" />
            </div>
            <div className="mq-field">
              <label>Foto de la Marquilla (Opcional)</label>
              <input type="file" accept="image/*" onChange={handleSamplePhoto} />
            </div>
          </div>

          {imagenMuestra && (
            <div style={{ marginBottom: '14px', display: 'flex', alignItems: 'center', gap: '12px' }}>
              <img
                src={imagenMuestra}
                alt="Muestra"
                style={{ maxHeight: '110px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
              />
              <button type="button" className="mq-btn mq-btn-sm mq-btn-danger" onClick={() => setImagenMuestra(null)}>
                Quitar foto
              </button>
            </div>
          )}

          <div
            style={{
              background: 'white',
              border: '1px solid #e2e8f0',
              borderRadius: '8px',
              padding: '10px 14px',
              fontSize: '0.84rem',
              color: '#334155',
              marginBottom: '14px',
            }}
          >
            <strong>DECLARACIÓN DE VERIFICACIÓN:</strong> {DECLARACION_OFICIAL}
          </div>

          <div className="mq-field" style={{ marginBottom: '14px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label>Firma Digital de Aprobación (Opcional si se imprimirá para firma física)</label>
              <button
                type="button"
                className="mq-btn mq-btn-sm"
                onClick={() => sigRef.current?.clear()}
              >
                <i className="fa-solid fa-eraser"></i> Limpiar Firma
              </button>
            </div>
            <div
              ref={sigWrapRef}
              style={{
                border: '2px dashed #cbd5e1',
                borderRadius: '10px',
                background: 'white',
                overflow: 'hidden',
                width: '100%',
              }}
            >
              <SignatureCanvas
                ref={sigRef}
                penColor="#111827"
                minWidth={1.8}
                maxWidth={3.5}
                clearOnResize={false}
                canvasProps={{
                  width: sigWidth,
                  height: 160,
                  style: { display: 'block', width: `${sigWidth}px`, height: '160px', cursor: 'crosshair' },
                }}
              />
            </div>
          </div>

          <div className="mq-field" style={{ marginBottom: '14px' }}>
            <label>Observación (Opcional)</label>
            <input type="text" value={observacion} onChange={(e) => setObservacion(e.target.value)} placeholder="Comentarios adicionales..." />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <button type="button" className="mq-btn" onClick={() => setShowForm(false)}>Cancelar</button>
            <button type="submit" className="mq-btn mq-btn-success" disabled={saving}>
              <i className="fa-solid fa-check"></i> {saving ? 'Guardando...' : 'Guardar Aprobación'}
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
            placeholder="Buscar por consecutivo, referencia, nombre o cargo..."
          />
        </div>
      </div>

      <div className="mq-table-wrap">
        <table className="mq-table">
          <thead>
            <tr>
              <th>Consecutivo / Fecha</th>
              <th>Referencia / Marquilla</th>
              <th>Aprobado Por</th>
              <th>Muestra / Firma</th>
              <th style={{ textAlign: 'center' }}>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {paginated.length > 0 ? (
              paginated.map((a) => (
                <tr key={a.id}>
                  <td>
                    <strong>{a.consecutivo}</strong>
                    <div style={{ fontSize: '0.76rem', color: '#64748b' }}>{a.fecha}</div>
                  </td>
                  <td>
                    <strong>{a.marquillaReferencia}</strong>
                    {a.pedido && <div style={{ fontSize: '0.76rem', color: '#64748b' }}>Pedido: {a.pedido}</div>}
                  </td>
                  <td>
                    <strong>{a.nombre}</strong>
                    <div style={{ fontSize: '0.76rem', color: '#64748b' }}>{a.cargo}</div>
                  </td>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      {a.imagenMuestra ? (
                        <span className="mq-badge badge-toalla">Con Foto</span>
                      ) : (
                        <span className="mq-badge badge-cancelado" style={{ textDecoration: 'none' }}>Física</span>
                      )}
                      {a.firma ? (
                        <span className="mq-badge badge-cumplido">Firmada</span>
                      ) : (
                        <span className="mq-badge badge-pendiente">Para Firma Física</span>
                      )}
                    </div>
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: '6px', justifyContent: 'center' }}>
                      <button type="button" className="mq-btn mq-btn-sm mq-btn-teal" onClick={() => setViewRecord(a)}>
                        <i className="fa-solid fa-print"></i> Formato / Imprimir
                      </button>
                      <button type="button" className="mq-btn mq-btn-sm mq-btn-danger" onClick={() => handleDelete(a)}>
                        <i className="fa-solid fa-trash"></i>
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={5} style={{ textAlign: 'center', padding: '32px', color: '#64748b' }}>
                  No hay aprobaciones registradas aún. Haz clic en <strong>Nueva Aprobación de Marquilla</strong> para crear una.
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
      {viewRecord && (
        <div className="mq-modal-overlay">
          <div className="mq-modal-content printable-aprobacion-root" style={{ maxWidth: '720px' }}>
            <div className="mq-modal-header no-print">
              <h3>Formato de Aprobación — {viewRecord.consecutivo}</h3>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button type="button" className="mq-btn mq-btn-primary mq-btn-sm" onClick={() => window.print()}>
                  <i className="fa-solid fa-print"></i> Imprimir / PDF
                </button>
                <button type="button" className="mq-btn mq-btn-sm" onClick={() => setViewRecord(null)}>✕</button>
              </div>
            </div>

            <div className="aprobacion-sheet">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid #1e293b', paddingBottom: '12px', marginBottom: '16px' }}>
                <img src="/img/logo-contexsas.png" alt="Contexsas" style={{ height: '42px', objectFit: 'contain' }} />
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '1.15rem', fontWeight: 800 }}>APROBACIÓN DE MARQUILLA</div>
                  <div style={{ fontSize: '0.82rem', color: '#475569' }}>Consecutivo: <strong>{viewRecord.consecutivo}</strong></div>
                </div>
              </div>

              <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '16px', fontSize: '0.9rem' }}>
                <tbody>
                  <tr>
                    <td style={{ border: '1px solid #94a3b8', padding: '8px 12px', fontWeight: 700, width: '28%', background: '#f8fafc' }}>NOMBRE</td>
                    <td style={{ border: '1px solid #94a3b8', padding: '8px 12px' }}>{viewRecord.nombre}</td>
                  </tr>
                  <tr>
                    <td style={{ border: '1px solid #94a3b8', padding: '8px 12px', fontWeight: 700, background: '#f8fafc' }}>CARGO</td>
                    <td style={{ border: '1px solid #94a3b8', padding: '8px 12px' }}>{viewRecord.cargo}</td>
                  </tr>
                  <tr>
                    <td style={{ border: '1px solid #94a3b8', padding: '8px 12px', fontWeight: 700, background: '#f8fafc' }}>FECHA</td>
                    <td style={{ border: '1px solid #94a3b8', padding: '8px 12px' }}>{viewRecord.fecha}</td>
                  </tr>
                  <tr>
                    <td style={{ border: '1px solid #94a3b8', padding: '8px 12px', fontWeight: 700, background: '#f8fafc' }}>REFERENCIA / MARQUILLA</td>
                    <td style={{ border: '1px solid #94a3b8', padding: '8px 12px' }}>
                      {viewRecord.marquillaReferencia} {viewRecord.pedido ? `— Pedido: ${viewRecord.pedido}` : ''}
                    </td>
                  </tr>
                </tbody>
              </table>

              <div className="aprobacion-sample-box">
                {viewRecord.imagenMuestra ? (
                  <img
                    src={viewRecord.imagenMuestra}
                    alt="Muestra de marquilla"
                    style={{ maxHeight: '220px', maxWidth: '100%', objectFit: 'contain' }}
                  />
                ) : (
                  <span style={{ color: '#64748b', fontWeight: 700, letterSpacing: '0.05em' }}>
                    ESPACIO PARA PEGAR LA MARQUILLA
                  </span>
                )}
              </div>

              <p style={{ fontSize: '0.86rem', lineHeight: 1.5, marginBottom: '28px', textAlign: 'justify' }}>
                <strong>DECLARACIÓN DE VERIFICACIÓN:</strong> {DECLARACION_OFICIAL}
              </p>

              {viewRecord.observacion && (
                <p style={{ fontSize: '0.84rem', marginBottom: '24px', color: '#334155' }}>
                  <strong>Observaciones:</strong> {viewRecord.observacion}
                </p>
              )}

              <div style={{ width: '280px', margin: '28px auto 0 auto', textAlign: 'center' }}>
                <div style={{ height: '72px', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', marginBottom: '4px' }}>
                  {viewRecord.firma && (
                    <img src={viewRecord.firma} alt="Firma" style={{ maxHeight: '68px', maxWidth: '100%', objectFit: 'contain' }} />
                  )}
                </div>
                <div style={{ borderTop: '1px solid #0f172a', paddingTop: '6px', fontSize: '0.86rem' }}>
                  <strong>FIRMA:</strong> {viewRecord.nombre}
                  <div style={{ fontSize: '0.78rem', color: '#475569' }}>{viewRecord.cargo}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

