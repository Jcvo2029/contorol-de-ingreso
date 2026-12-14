export type MarquillaArea = 'Toalla' | 'Hamaca' | 'Maquila / Otras';
export type MarquillaPresentacion = 'Rollo' | 'Cortadas' | 'Mixto';
export type MarquillaPrioridad = 'Normal' | 'Prioridad';
export type RequisicionEstado = 'Pendiente' | 'Parcial' | 'Cumplido' | 'Cancelado';
export type DestinoEntrega = 'Pendiente' | 'Almacén' | 'Producción';

export interface MarquillaRequisicion {
  id: string;
  area: MarquillaArea;
  fechaSolicitud: string; // YYYY-MM-DD
  pedido: string;
  marquilla: string;
  medida: string;
  lote: string;
  fechaProgramada: string;
  fechaProgramadaOriginal?: string;
  reprogramadoMotivo?: string;
  presentacion: MarquillaPresentacion;
  prioridad: MarquillaPrioridad;
  cantidadSolicitada: number;
  cantidadRealizada: number;
  observacion: string;
  motivoCancelacion?: string;
  estado: RequisicionEstado;
  enCalendario?: boolean;
  creadoPor?: string;
  createdAt?: any;
}

export interface MarquillaProduccion {
  id: string;
  fecha: string; // YYYY-MM-DD
  area: MarquillaArea;
  pedido: string;
  marquilla: string;
  medida: string;
  lote: string;
  cantidad: number; // Cantidad producida real
  cantidadSolicitada?: number; // Cantidad solicitada de referencia (si proviene de requisición)
  presentacion: MarquillaPresentacion;
  prioridad?: MarquillaPrioridad;
  requisicionId?: string;
  entregadoAlmacen: boolean;
  fechaEntregaAlmacen?: string;
  destinoEntrega?: DestinoEntrega;
  fechaEntrega?: string;
  ultimaReversion?: {
    motivo: string;
    revertidoPor: string;
    fechaReversion: string;
    destinoAnterior: DestinoEntrega;
  };
  observacion?: string;
  enCalendario?: boolean;
  registradoPor?: string;
  createdAt?: any;
}

export interface MarquillaInsumo {
  id: string;
  nombre: string;
  medida: string;
  unidad: string;
  saldoActual: number;
  stockMinimo: number;
  ultimaFecha: string;
  observacion?: string;
  updatedAt?: any;
}

export interface MarquillaInsumoMovimiento {
  id: string;
  insumoId: string;
  insumoNombre: string;
  insumoMedida: string;
  fecha: string; // YYYY-MM-DD
  tipo: 'Ingreso' | 'Consumo';
  cantidad: number;
  saldoAnterior: number;
  saldoFinal: number;
  destino: 'Producción Interna' | 'Maquila' | 'Ingreso Almacén';
  observacion?: string;
  enCalendario?: boolean;
  registradoPor?: string;
  createdAt?: any;
}

export interface MarquillaSolicitudSiesa {
  id: string;
  fechaSolicitud: string; // YYYY-MM-DD
  marquillaSolicitada: string;
  medida?: string;
  descripcion?: string;
  sugerenciaSiesa?: string;
  referenciaId?: string;
  fechaCreacion: string;
  codigoSiesa: string;
  responsable: string;
  destinatarioEmail?: string;
  emailEnviado?: boolean;
  emailEnviadoEn?: string;
  emailError?: string;
  observacion: string;
  estado: 'Pendiente' | 'Creada';
  creadoPor?: string;
  createdAt?: any;
}

export interface DraftAprobacion {
  marquillaReferencia: string;
  pedido?: string;
  area?: MarquillaArea;
  medida?: string;
  presentacion?: MarquillaPresentacion;
}

export interface DraftSiesa {
  marquillaSolicitada: string;
  medida?: string;
  referenciaId?: string;
}

export interface MarquillaAprobacionItem {
  referencia: string;
  medida: string;
  imagenMuestra?: string | null;
}

export interface MarquillaAprobacion {
  id: string;
  consecutivo: string;
  nombre: string;
  cargo: string;
  aprobadorEmail?: string;
  fecha: string; // YYYY-MM-DD
  marquillaReferencia: string;
  medida?: string;
  pedido?: string;
  imagenMuestra?: string | null;
  items?: MarquillaAprobacionItem[];
  firma: string | null;
  approvalToken?: string;
  estadoAprobacion?: 'Pendiente' | 'Aprobada' | 'Rechazada';
  motivoRechazo?: string;
  fechaAprobacion?: string;
  emailEnviado?: boolean;
  emailEnviadoA?: string;
  emailEnviadoEn?: string;
  emailError?: string;
  observacion?: string;
  creadoPor?: string;
  createdAt?: any;
}

export interface MarquillaReferencia {
  id: string;
  referencia: string;
  area: MarquillaArea;
  medida: string;
  presentacion: MarquillaPresentacion;
  codigoSiesa: string;
  composicion: string;
  observacion?: string;
  creadoPor?: string;
  createdAt?: any;
}
