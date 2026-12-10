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
  presentacion: MarquillaPresentacion;
  prioridad: MarquillaPrioridad;
  cantidadSolicitada: number;
  cantidadRealizada: number;
  observacion: string;
  motivoCancelacion?: string;
  estado: RequisicionEstado;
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
  cantidad: number;
  presentacion: MarquillaPresentacion;
  requisicionId?: string;
  entregadoAlmacen: boolean;
  fechaEntregaAlmacen?: string;
  destinoEntrega?: DestinoEntrega;
  fechaEntrega?: string;
  observacion?: string;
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
  registradoPor?: string;
  createdAt?: any;
}

export interface MarquillaSolicitudSiesa {
  id: string;
  fechaSolicitud: string; // YYYY-MM-DD
  marquillaSolicitada: string;
  fechaCreacion: string;
  codigoSiesa: string;
  responsable: string;
  observacion: string;
  estado: 'Pendiente' | 'Creada';
  creadoPor?: string;
  createdAt?: any;
}

export interface MarquillaAprobacion {
  id: string;
  consecutivo: string;
  nombre: string;
  cargo: string;
  fecha: string; // YYYY-MM-DD
  marquillaReferencia: string;
  pedido?: string;
  imagenMuestra?: string | null;
  firma: string | null;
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
