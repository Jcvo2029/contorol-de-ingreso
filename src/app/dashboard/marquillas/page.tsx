"use client";
import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, db } from '@/lib/firebase';
import {
  SEED_INSUMOS_MARQUILLAS,
  SEED_REQUISICIONES_DIC_2026,
  SEED_SOLICITUDES_SIESA_2026,
} from '@/lib/marquillasSeedData';
import { SEED_REFERENCIAS_MARQUILLAS } from '@/lib/marquillasReferenciasSeed';
import {
  DraftAprobacion,
  DraftSiesa,
  MarquillaAprobacion,
  MarquillaInsumo,
  MarquillaInsumoMovimiento,
  MarquillaProduccion,
  MarquillaReferencia,
  MarquillaRequisicion,
  MarquillaSolicitudSiesa,
} from './types';
import RequisicionesTab from './RequisicionesTab';
import ProduccionTab from './ProduccionTab';
import InsumosTab from './InsumosTab';
import SolicitudesSiesaTab from './SolicitudesSiesaTab';
import AprobacionTab from './AprobacionTab';
import ReferenciasTab from './ReferenciasTab';
import CalendarioTab from './CalendarioTab';
import { getLocalTodayStr } from './utils';
import './marquillas.css';

type ActiveTab = 'requisiciones' | 'calendario' | 'produccion' | 'referencias' | 'insumos' | 'siesa' | 'aprobacion';

export default function MarquillasPage() {
  const [authorized, setAuthorized] = useState<boolean | null>(null);
  const [userName, setUserName] = useState('Marquillas');
  const [activeTab, setActiveTab] = useState<ActiveTab>('requisiciones');

  // Collections state
  const [requisiciones, setRequisiciones] = useState<MarquillaRequisicion[]>([]);
  const [produccion, setProduccion] = useState<MarquillaProduccion[]>([]);
  const [insumos, setInsumos] = useState<MarquillaInsumo[]>([]);
  const [movimientos, setMovimientos] = useState<MarquillaInsumoMovimiento[]>([]);
  const [solicitudesSiesa, setSolicitudesSiesa] = useState<MarquillaSolicitudSiesa[]>([]);
  const [aprobaciones, setAprobaciones] = useState<MarquillaAprobacion[]>([]);
  const [referencias, setReferencias] = useState<MarquillaReferencia[]>([]);

  // Cross-tab workflow drafts (Requisición -> Aprobación, Producción -> SIESA, Calendario -> Requisición)
  const [draftAprobacion, setDraftAprobacion] = useState<DraftAprobacion | null>(null);
  const [draftSiesa, setDraftSiesa] = useState<DraftSiesa | null>(null);
  const [draftReqSearch, setDraftReqSearch] = useState<string | null>(null);
  const [draftReqFechaProgramada, setDraftReqFechaProgramada] = useState<string | null>(null);

  // Initial seed status
  const [seeding, setSeeding] = useState(false);
  const [seedMessage, setSeedMessage] = useState('');
  const seedAttemptedRef = useRef(false);
  const refsSeedAttemptedRef = useRef(false);

  // Access check: ONLY Admin and Marquillas
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setAuthorized(false);
        return;
      }

      let role = 'Empleado';
      let name = fbUser.email?.split('@')[0] || 'Usuario';

      const stored = localStorage.getItem('user');
      if (stored) {
        try {
          const parsed = JSON.parse(stored);
          if (parsed.role) role = parsed.role;
          if (parsed.name) name = parsed.name;
        } catch {}
      }

      try {
        const uDoc = await getDoc(doc(db, 'users', fbUser.uid));
        if (uDoc.exists()) {
          const d = uDoc.data();
          if (d.role) role = d.role;
          if (d.name) name = d.name;
        }
      } catch (err) {
        console.warn('Error verificando rol:', err);
      }

      setUserName(name);
      setAuthorized(role === 'Admin' || role === 'Marquillas');
    });

    return () => unsub();
  }, []);

  // Idempotent one-time automatic import of Excel 2026 data (balances, Dec requisitions & 60 SIESA requests)
  useEffect(() => {
    if (!authorized || seedAttemptedRef.current) return;
    seedAttemptedRef.current = true;

    const runAutoSeedIfNeeded = async () => {
      try {
        const seedFlagRef = doc(db, 'configuracion', 'marquillas_seed_v1');
        const flagSnap = await getDoc(seedFlagRef);
        if (flagSnap.exists() && flagSnap.data()?.completed) return;

        // Also double check if insumos already exist so we never duplicate
        const existingInsumos = await getDocs(collection(db, 'marquillas_insumos'));
        if (!existingInsumos.empty) {
          await setDoc(seedFlagRef, { completed: true, updatedAt: serverTimestamp() }, { merge: true }).catch(() => {});
          return;
        }

        setSeeding(true);
        const batch = writeBatch(db);

        // 1. Seed 3 Insumos with Nov 30 closing balances
        for (const ins of SEED_INSUMOS_MARQUILLAS) {
          batch.set(doc(db, 'marquillas_insumos', ins.id), {
            nombre: ins.nombre,
            medida: ins.medida,
            unidad: ins.unidad,
            saldoActual: ins.saldoActual,
            stockMinimo: ins.stockMinimo,
            ultimaFecha: ins.ultimaFecha,
            observacion: ins.observacion,
            updatedAt: serverTimestamp(),
          });
        }

        // 2. Seed December 2026 Requisiciones (Toalla + Hamaca pending/completed)
        SEED_REQUISICIONES_DIC_2026.forEach((req, idx) => {
          const ref = doc(db, 'marquillas_requisiciones', `seed_req_${String(idx + 1).padStart(3, '0')}`);
          batch.set(ref, {
            ...req,
            creadoPor: 'Importación Excel 2026',
            createdAt: serverTimestamp(),
          });

          // If already fulfilled in December, also mirror into Producción Diaria so monthly totals match!
          if (req.cantidadRealizada > 0) {
            const prodRef = doc(db, 'marquillas_produccion', `seed_prod_${String(idx + 1).padStart(3, '0')}`);
            batch.set(prodRef, {
              fecha: req.fechaSolicitud,
              area: req.area,
              pedido: req.pedido,
              marquilla: req.marquilla,
              medida: req.medida,
              lote: req.lote,
              cantidadSolicitada: req.cantidadSolicitada,
              cantidad: req.cantidadRealizada,
              presentacion: req.presentacion,
              prioridad: req.prioridad,
              requisicionId: ref.id,
              destinoEntrega: 'Almacén',
              fechaEntrega: req.fechaSolicitud,
              entregadoAlmacen: true,
              fechaEntregaAlmacen: req.fechaSolicitud,
              observacion: req.observacion,
              registradoPor: 'Importación Excel 2026',
              createdAt: serverTimestamp(),
            });
          }
        });

        // 3. Seed 60 Solicitudes de Creación en SIESA
        SEED_SOLICITUDES_SIESA_2026.forEach((sol, idx) => {
          const ref = doc(db, 'marquillas_solicitudes_siesa', `seed_siesa_${String(idx + 1).padStart(3, '0')}`);
          batch.set(ref, {
            ...sol,
            creadoPor: 'Importación Excel 2026',
            createdAt: serverTimestamp(),
          });
        });

        batch.set(seedFlagRef, {
          completed: true,
          importedAt: serverTimestamp(),
          counts: {
            insumos: SEED_INSUMOS_MARQUILLAS.length,
            requisiciones: SEED_REQUISICIONES_DIC_2026.length,
            solicitudesSiesa: SEED_SOLICITUDES_SIESA_2026.length,
          },
        });

        await batch.commit();
        setSeedMessage(
          `Datos iniciales precargados desde Excel: ${SEED_INSUMOS_MARQUILLAS.length} insumos (saldos de noviembre), ${SEED_REQUISICIONES_DIC_2026.length} requisiciones de diciembre y ${SEED_SOLICITUDES_SIESA_2026.length} solicitudes SIESA.`
        );
        setTimeout(() => setSeedMessage(''), 7000);
      } catch (err) {
        console.error('Error en precarga inicial de Marquillas:', err);
      } finally {
        setSeeding(false);
      }
    };

    runAutoSeedIfNeeded();
  }, [authorized]);

  // Separate idempotent one-time seed for the 435 consolidated Marquillas references catalog
  useEffect(() => {
    if (!authorized || refsSeedAttemptedRef.current) return;
    refsSeedAttemptedRef.current = true;

    const runRefsSeedIfNeeded = async () => {
      try {
        const flagRef = doc(db, 'configuracion', 'marquillas_refs_seed_v1');
        const flagSnap = await getDoc(flagRef);
        if (flagSnap.exists() && flagSnap.data()?.completed) return;

        const existingRefs = await getDocs(collection(db, 'marquillas_referencias'));
        if (!existingRefs.empty) {
          await setDoc(flagRef, { completed: true, updatedAt: serverTimestamp() }, { merge: true }).catch(() => {});
          return;
        }

        setSeeding(true);
        // Chunk commits at 400 docs each to stay safely under Firestore's 500-op batch limit
        const chunkSize = 400;
        for (let start = 0; start < SEED_REFERENCIAS_MARQUILLAS.length; start += chunkSize) {
          const chunk = SEED_REFERENCIAS_MARQUILLAS.slice(start, start + chunkSize);
          const batch = writeBatch(db);
          chunk.forEach((item, offset) => {
            const idx = start + offset + 1;
            const refDoc = doc(db, 'marquillas_referencias', `seed_ref_${String(idx).padStart(4, '0')}`);
            batch.set(refDoc, {
              ...item,
              observacion: '',
              creadoPor: 'Catálogo Excel 2026',
              createdAt: serverTimestamp(),
            });
          });
          await batch.commit();
        }

        await setDoc(flagRef, {
          completed: true,
          count: SEED_REFERENCIAS_MARQUILLAS.length,
          importedAt: serverTimestamp(),
        });
      } catch (err) {
        console.error('Error precargando catálogo de referencias:', err);
      } finally {
        setSeeding(false);
      }
    };

    runRefsSeedIfNeeded();
  }, [authorized]);

  // Real-time Firestore listeners
  useEffect(() => {
    if (!authorized) return;

    const unsubReq = onSnapshot(
      query(collection(db, 'marquillas_requisiciones'), orderBy('fechaSolicitud', 'desc')),
      (snap) => {
        const list: MarquillaRequisicion[] = [];
        snap.forEach((d) => list.push({ id: d.id, ...d.data() } as MarquillaRequisicion));
        setRequisiciones(list);
      }
    );

    const unsubProd = onSnapshot(
      query(collection(db, 'marquillas_produccion'), orderBy('fecha', 'desc')),
      (snap) => {
        const list: MarquillaProduccion[] = [];
        snap.forEach((d) => list.push({ id: d.id, ...d.data() } as MarquillaProduccion));
        setProduccion(list);
      }
    );

    const unsubIns = onSnapshot(collection(db, 'marquillas_insumos'), (snap) => {
      const list: MarquillaInsumo[] = [];
      snap.forEach((d) => list.push({ id: d.id, ...d.data() } as MarquillaInsumo));
      list.sort((a, b) => a.nombre.localeCompare(b.nombre));
      setInsumos(list);
    });

    const unsubMov = onSnapshot(
      query(collection(db, 'marquillas_insumos_movimientos'), orderBy('fecha', 'desc')),
      (snap) => {
        const list: MarquillaInsumoMovimiento[] = [];
        snap.forEach((d) => list.push({ id: d.id, ...d.data() } as MarquillaInsumoMovimiento));
        setMovimientos(list);
      }
    );

    const unsubSiesa = onSnapshot(
      query(collection(db, 'marquillas_solicitudes_siesa'), orderBy('fechaSolicitud', 'desc')),
      (snap) => {
        const list: MarquillaSolicitudSiesa[] = [];
        snap.forEach((d) => list.push({ id: d.id, ...d.data() } as MarquillaSolicitudSiesa));
        setSolicitudesSiesa(list);
      }
    );

    const unsubAprob = onSnapshot(
      query(collection(db, 'marquillas_aprobaciones'), orderBy('fecha', 'desc')),
      (snap) => {
        const list: MarquillaAprobacion[] = [];
        snap.forEach((d) => list.push({ id: d.id, ...d.data() } as MarquillaAprobacion));
        setAprobaciones(list);
      }
    );

    const unsubRefs = onSnapshot(collection(db, 'marquillas_referencias'), (snap) => {
      const list: MarquillaReferencia[] = [];
      snap.forEach((d) => list.push({ id: d.id, ...d.data() } as MarquillaReferencia));
      list.sort(
        (a, b) =>
          (a.area || '').localeCompare(b.area || '') ||
          (a.referencia || '').localeCompare(b.referencia || '') ||
          (a.medida || '').localeCompare(b.medida || '')
      );
      setReferencias(list);
    });

    return () => {
      unsubReq();
      unsubProd();
      unsubIns();
      unsubMov();
      unsubSiesa();
      unsubAprob();
      unsubRefs();
    };
  }, [authorized]);

  // Global KPIs
  const kpis = useMemo(() => {
    const currentMonth = getLocalTodayStr().slice(0, 7);
    const reqPendientes = requisiciones.filter((r) => r.estado === 'Pendiente' || r.estado === 'Parcial').length;
    const prodMes = produccion
      .filter((p) => (p.fecha || '').startsWith(currentMonth))
      .reduce((acc, p) => acc + (Number(p.cantidad) || 0), 0);
    const insumosBajoStock = insumos.filter((i) => (Number(i.saldoActual) || 0) <= (Number(i.stockMinimo) || 0)).length;
    const siesaPendientes = solicitudesSiesa.filter((s) => s.estado === 'Pendiente').length;
    return { reqPendientes, prodMes, insumosBajoStock, siesaPendientes };
  }, [requisiciones, produccion, insumos, solicitudesSiesa]);

  if (authorized === null) {
    return (
      <div className="marquillas-container" style={{ textAlign: 'center', padding: '60px 20px', color: '#6b7280' }}>
        <i className="fa-solid fa-spinner fa-spin" style={{ fontSize: '1.6rem', marginBottom: '10px' }}></i>
        <p>Verificando acceso al módulo de Marquillas...</p>
      </div>
    );
  }

  if (!authorized) {
    return (
      <div className="marquillas-container">
        <div className="marquillas-header-card" style={{ borderLeftColor: '#ef4444' }}>
          <div>
            <h2 style={{ color: '#b91c1c' }}>
              <i className="fa-solid fa-lock"></i> Acceso Restringido
            </h2>
            <p>
              El módulo de <strong>Marquillas</strong> está habilitado únicamente para el rol{' '}
              <strong>Marquillas</strong> y administradores del sistema.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="marquillas-container">
      {/* Header */}
      <div className="marquillas-header-card">
        <div>
          <h2>
            <i className="fa-solid fa-tags" style={{ color: '#209D88' }}></i>
            Gestión Integral de Marquillas
          </h2>
          <p>
            Requisiciones por área, relación diaria de producción, control de resinas y nylon, solicitudes SIESA y aprobaciones digitales.
          </p>
        </div>
        {seeding && (
          <div style={{ fontSize: '0.86rem', fontWeight: 600, color: '#0f766e', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <i className="fa-solid fa-spinner fa-spin"></i> Precargando datos de Excel 2026...
          </div>
        )}
      </div>

      {seedMessage && (
        <div
          style={{
            background: '#ecfdf5',
            border: '1px solid #6ee7b7',
            color: '#065f46',
            padding: '12px 18px',
            borderRadius: '12px',
            fontWeight: 600,
            fontSize: '0.88rem',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <i className="fa-solid fa-circle-check"></i>
          <span>{seedMessage}</span>
        </div>
      )}

      {/* Global KPIs */}
      <div className="mq-kpi-grid">
        <div className="mq-kpi-card" style={{ cursor: 'pointer' }} onClick={() => setActiveTab('requisiciones')}>
          <div className="mq-kpi-icon" style={{ background: '#fffbeb', color: '#d97706' }}>
            <i className="fa-solid fa-clipboard-list"></i>
          </div>
          <div>
            <div className="mq-kpi-label">Requisiciones Pendientes</div>
            <div className="mq-kpi-value">{kpis.reqPendientes}</div>
          </div>
        </div>

        <div className="mq-kpi-card" style={{ cursor: 'pointer' }} onClick={() => setActiveTab('produccion')}>
          <div className="mq-kpi-icon" style={{ background: '#f0fdfa', color: '#0d9488' }}>
            <i className="fa-solid fa-chart-column"></i>
          </div>
          <div>
            <div className="mq-kpi-label">Producido Este Mes</div>
            <div className="mq-kpi-value">{kpis.prodMes.toLocaleString('es-CO')}</div>
          </div>
        </div>

        <div className="mq-kpi-card" style={{ cursor: 'pointer' }} onClick={() => setActiveTab('insumos')}>
          <div
            className="mq-kpi-icon"
            style={{
              background: kpis.insumosBajoStock > 0 ? '#fef2f2' : '#ecfdf5',
              color: kpis.insumosBajoStock > 0 ? '#dc2626' : '#059669',
            }}
          >
            <i className={`fa-solid ${kpis.insumosBajoStock > 0 ? 'fa-triangle-exclamation' : 'fa-boxes-stacked'}`}></i>
          </div>
          <div>
            <div className="mq-kpi-label">Insumos en Alerta</div>
            <div className="mq-kpi-value" style={{ color: kpis.insumosBajoStock > 0 ? '#dc2626' : '#059669' }}>
              {kpis.insumosBajoStock}
            </div>
          </div>
        </div>

        <div className="mq-kpi-card" style={{ cursor: 'pointer' }} onClick={() => setActiveTab('siesa')}>
          <div className="mq-kpi-icon" style={{ background: '#eff6ff', color: '#2563eb' }}>
            <i className="fa-solid fa-database"></i>
          </div>
          <div>
            <div className="mq-kpi-label">Solicitudes SIESA Pend.</div>
            <div className="mq-kpi-value">{kpis.siesaPendientes}</div>
          </div>
        </div>
      </div>

      {/* 5-Tab Bar */}
      <div className="mq-tabs-bar">
        <button
          type="button"
          className={`mq-tab-btn ${activeTab === 'requisiciones' ? 'active' : ''}`}
          onClick={() => setActiveTab('requisiciones')}
        >
          <i className="fa-solid fa-clipboard-list"></i>
          Requisiciones
          {kpis.reqPendientes > 0 && <span className="mq-tab-badge">{kpis.reqPendientes}</span>}
        </button>

        <button
          type="button"
          className={`mq-tab-btn ${activeTab === 'calendario' ? 'active' : ''}`}
          onClick={() => setActiveTab('calendario')}
        >
          <i className="fa-regular fa-calendar-days"></i>
          Calendario
        </button>

        <button
          type="button"
          className={`mq-tab-btn ${activeTab === 'produccion' ? 'active' : ''}`}
          onClick={() => setActiveTab('produccion')}
        >
          <i className="fa-solid fa-chart-column"></i>
          Producción Diaria
          <span className="mq-tab-badge-neutral">{produccion.length}</span>
        </button>

        <button
          type="button"
          className={`mq-tab-btn ${activeTab === 'referencias' ? 'active' : ''}`}
          onClick={() => setActiveTab('referencias')}
        >
          <i className="fa-solid fa-book"></i>
          Referencias
          <span className="mq-tab-badge-neutral">{referencias.length}</span>
        </button>

        <button
          type="button"
          className={`mq-tab-btn ${activeTab === 'insumos' ? 'active' : ''}`}
          onClick={() => setActiveTab('insumos')}
        >
          <i className="fa-solid fa-boxes-stacked"></i>
          Control de Insumos
          {kpis.insumosBajoStock > 0 && <span className="mq-tab-badge">{kpis.insumosBajoStock}</span>}
        </button>

        <button
          type="button"
          className={`mq-tab-btn ${activeTab === 'siesa' ? 'active' : ''}`}
          onClick={() => setActiveTab('siesa')}
        >
          <i className="fa-solid fa-database"></i>
          Creación en SIESA
          {kpis.siesaPendientes > 0 && <span className="mq-tab-badge">{kpis.siesaPendientes}</span>}
        </button>

        <button
          type="button"
          className={`mq-tab-btn ${activeTab === 'aprobacion' ? 'active' : ''}`}
          onClick={() => setActiveTab('aprobacion')}
        >
          <i className="fa-solid fa-stamp"></i>
          Aprobación de Marquillas
          <span className="mq-tab-badge-neutral">{aprobaciones.length}</span>
        </button>
      </div>

      {/* Active Tab Content */}
      {activeTab === 'requisiciones' && (
        <RequisicionesTab
          requisiciones={requisiciones}
          produccion={produccion}
          referencias={referencias}
          aprobaciones={aprobaciones}
          userName={userName}
          draftSearch={draftReqSearch}
          draftFechaProgramada={draftReqFechaProgramada}
          onClearCalendarDraft={() => {
            setDraftReqSearch(null);
            setDraftReqFechaProgramada(null);
          }}
          onRequestAprobacion={(draft) => {
            setDraftAprobacion(draft);
            setActiveTab('aprobacion');
          }}
        />
      )}
      {activeTab === 'calendario' && (
        <CalendarioTab
          requisiciones={requisiciones}
          produccion={produccion}
          onOpenRequisicion={(searchText) => {
            setDraftReqSearch(searchText);
            setDraftReqFechaProgramada(null);
            setActiveTab('requisiciones');
          }}
          onScheduleNewForDate={(fechaProg) => {
            setDraftReqFechaProgramada(fechaProg);
            setDraftReqSearch(null);
            setActiveTab('requisiciones');
          }}
        />
      )}
      {activeTab === 'produccion' && (
        <ProduccionTab
          produccion={produccion}
          referencias={referencias}
          requisiciones={requisiciones}
          solicitudesSiesa={solicitudesSiesa}
          userName={userName}
          onRequestSiesa={(draft) => {
            setDraftSiesa(draft);
            setActiveTab('siesa');
          }}
        />
      )}
      {activeTab === 'referencias' && (
        <ReferenciasTab referencias={referencias} userName={userName} />
      )}
      {activeTab === 'insumos' && (
        <InsumosTab insumos={insumos} movimientos={movimientos} userName={userName} />
      )}
      {activeTab === 'siesa' && (
        <SolicitudesSiesaTab
          solicitudes={solicitudesSiesa}
          referencias={referencias}
          userName={userName}
          draftSiesa={draftSiesa}
          onClearDraft={() => setDraftSiesa(null)}
        />
      )}
      {activeTab === 'aprobacion' && (
        <AprobacionTab
          aprobaciones={aprobaciones}
          referencias={referencias}
          userName={userName}
          draftAprobacion={draftAprobacion}
          onClearDraft={() => setDraftAprobacion(null)}
        />
      )}
    </div>
  );
}

