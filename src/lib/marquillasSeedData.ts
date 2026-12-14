// Datos iniciales extraídos automáticamente de los archivos Excel del Área de Marquillas (2026)

export interface SeedInsumo {
  id: string;
  nombre: string;
  medida: string;
  unidad: string;
  saldoActual: number;
  stockMinimo: number;
  ultimaFecha: string;
  observacion: string;
}

export interface SeedRequisicion {
  area: 'Toalla' | 'Hamaca' | 'Maquila / Otras';
  fechaSolicitud: string;
  pedido: string;
  marquilla: string;
  medida: string;
  lote: string;
  fechaProgramada: string;
  presentacion: 'Rollo' | 'Cortadas' | 'Mixto';
  prioridad: 'Normal' | 'Prioridad';
  cantidadSolicitada: number;
  cantidadRealizada: number;
  observacion: string;
  estado: 'Pendiente' | 'Parcial' | 'Cumplido' | 'Cancelado';
}

export interface SeedSolicitudSiesa {
  fechaSolicitud: string;
  marquillaSolicitada: string;
  fechaCreacion: string;
  codigoSiesa: string;
  responsable: string;
  observacion: string;
  estado: 'Pendiente' | 'Creada';
}

export const SEED_INSUMOS_MARQUILLAS: SeedInsumo[] = [
  {
    "id": "resina-pequena",
    "nombre": "Resina Textil Pequeña",
    "medida": "35M*250M",
    "unidad": "Rollo",
    "saldoActual": 30,
    "stockMinimo": 20,
    "ultimaFecha": "2026-11-30",
    "observacion": "Saldo final de Noviembre 2026 (Excel Control de Insumos)"
  },
  {
    "id": "resina-grande",
    "nombre": "Resina Textil Grande",
    "medida": "110MM*300M",
    "unidad": "Rollo",
    "saldoActual": 33,
    "stockMinimo": 3,
    "ultimaFecha": "2026-11-30",
    "observacion": "Saldo final de Noviembre 2026 (Excel Control de Insumos)"
  },
  {
    "id": "nailon-blanco",
    "nombre": "Nylon Blanco",
    "medida": "30MMx200M",
    "unidad": "Rollo",
    "saldoActual": 88,
    "stockMinimo": 20,
    "ultimaFecha": "2026-11-30",
    "observacion": "Saldo final de Noviembre 2026 (Excel Control de Insumos)"
  }
];

export const SEED_REQUISICIONES_DIC_2026: SeedRequisicion[] = [
  {
    "area": "Toalla",
    "fechaSolicitud": "2026-12-01",
    "pedido": "LINEA",
    "marquilla": "TELARY CON INSTRUCCIONES",
    "medida": "30x30",
    "lote": "",
    "fechaProgramada": "2026-12-01",
    "presentacion": "Cortadas",
    "prioridad": "Prioridad",
    "cantidadSolicitada": 3000,
    "cantidadRealizada": 3000,
    "observacion": "CORTADAS, PRIORIDAD",
    "estado": "Cumplido"
  },
  {
    "area": "Toalla",
    "fechaSolicitud": "2026-12-01",
    "pedido": "LINEA",
    "marquilla": "TELARY CON INSTRUCCIONES",
    "medida": "70x140",
    "lote": "",
    "fechaProgramada": "2026-12-01",
    "presentacion": "Mixto",
    "prioridad": "Prioridad",
    "cantidadSolicitada": 10000,
    "cantidadRealizada": 10000,
    "observacion": "CORTADAS, Y ROLLO PRIORIDAD — 3 MIL CORTADAS Y 7 MIL EN ROLLO",
    "estado": "Cumplido"
  },
  {
    "area": "Toalla",
    "fechaSolicitud": "2026-12-01",
    "pedido": "LINEA",
    "marquilla": "TELARY CON INSTRUCCIONES",
    "medida": "50x70",
    "lote": "",
    "fechaProgramada": "2026-12-01",
    "presentacion": "Cortadas",
    "prioridad": "Prioridad",
    "cantidadSolicitada": 1000,
    "cantidadRealizada": 1000,
    "observacion": "CORTADAS, PRIORIDAD",
    "estado": "Cumplido"
  },
  {
    "area": "Toalla",
    "fechaSolicitud": "2026-12-01",
    "pedido": "LINEA",
    "marquilla": "TOASIS",
    "medida": "70x140",
    "lote": "",
    "fechaProgramada": "2026-12-01",
    "presentacion": "Rollo",
    "prioridad": "Normal",
    "cantidadSolicitada": 3000,
    "cantidadRealizada": 3000,
    "observacion": "ROLLO",
    "estado": "Cumplido"
  },
  {
    "area": "Toalla",
    "fechaSolicitud": "2026-12-01",
    "pedido": "3478",
    "marquilla": "QUALITY",
    "medida": "70x140",
    "lote": "",
    "fechaProgramada": "2026-12-01",
    "presentacion": "Cortadas",
    "prioridad": "Prioridad",
    "cantidadSolicitada": 1500,
    "cantidadRealizada": 2000,
    "observacion": "CORTADAS, PRIORIDAD — Producidas 2.000 uds (solicitadas 1.500)",
    "estado": "Cumplido"
  },
  {
    "area": "Toalla",
    "fechaSolicitud": "2026-12-02",
    "pedido": "3493",
    "marquilla": "TELARY",
    "medida": "30x30",
    "lote": "",
    "fechaProgramada": "2026-12-02",
    "presentacion": "Rollo",
    "prioridad": "Normal",
    "cantidadSolicitada": 10000,
    "cantidadRealizada": 10000,
    "observacion": "ROLLO",
    "estado": "Cumplido"
  },
  {
    "area": "Toalla",
    "fechaSolicitud": "2026-12-02",
    "pedido": "Sin N°",
    "marquilla": "SOLO MEDIDA",
    "medida": "70x140",
    "lote": "",
    "fechaProgramada": "2026-12-02",
    "presentacion": "Cortadas",
    "prioridad": "Normal",
    "cantidadSolicitada": 4000,
    "cantidadRealizada": 4000,
    "observacion": "CORTADAS",
    "estado": "Cumplido"
  },
  {
    "area": "Toalla",
    "fechaSolicitud": "2026-12-02",
    "pedido": "Sin N°",
    "marquilla": "SOLO MEDIDA",
    "medida": "50x80",
    "lote": "",
    "fechaProgramada": "2026-12-02",
    "presentacion": "Cortadas",
    "prioridad": "Normal",
    "cantidadSolicitada": 4000,
    "cantidadRealizada": 4000,
    "observacion": "CORTADAS",
    "estado": "Cumplido"
  },
  {
    "area": "Toalla",
    "fechaSolicitud": "2026-12-02",
    "pedido": "LINEA",
    "marquilla": "DISNEY KIDS",
    "medida": "60x120",
    "lote": "",
    "fechaProgramada": "2026-12-02",
    "presentacion": "Rollo",
    "prioridad": "Normal",
    "cantidadSolicitada": 5000,
    "cantidadRealizada": 5000,
    "observacion": "ROLLO",
    "estado": "Cumplido"
  },
  {
    "area": "Toalla",
    "fechaSolicitud": "2026-12-02",
    "pedido": "LINEA",
    "marquilla": "TELARY",
    "medida": "100x180",
    "lote": "",
    "fechaProgramada": "2026-12-02",
    "presentacion": "Cortadas",
    "prioridad": "Normal",
    "cantidadSolicitada": 300,
    "cantidadRealizada": 500,
    "observacion": "CORTADAS — Producidas 500 uds (solicitadas 300)",
    "estado": "Cumplido"
  },
  {
    "area": "Toalla",
    "fechaSolicitud": "2026-12-03",
    "pedido": "3391",
    "marquilla": "DUPREE",
    "medida": "30x50",
    "lote": "",
    "fechaProgramada": "2026-12-03",
    "presentacion": "Cortadas",
    "prioridad": "Normal",
    "cantidadSolicitada": 1000,
    "cantidadRealizada": 1000,
    "observacion": "CORTADAS, SET ALMA",
    "estado": "Cumplido"
  },
  {
    "area": "Toalla",
    "fechaSolicitud": "2026-12-03",
    "pedido": "LINEA",
    "marquilla": "TELARY CON INSTRUCCIONES",
    "medida": "60x120",
    "lote": "",
    "fechaProgramada": "2026-12-03",
    "presentacion": "Rollo",
    "prioridad": "Normal",
    "cantidadSolicitada": 3000,
    "cantidadRealizada": 4000,
    "observacion": "ROLLO — Producidas 4.000 uds (solicitadas 3.000)",
    "estado": "Cumplido"
  },
  {
    "area": "Toalla",
    "fechaSolicitud": "2026-12-03",
    "pedido": "LINEA",
    "marquilla": "TELARY CON INSTRUCCIONES",
    "medida": "35x70",
    "lote": "",
    "fechaProgramada": "2026-12-03",
    "presentacion": "Rollo",
    "prioridad": "Normal",
    "cantidadSolicitada": 1000,
    "cantidadRealizada": 1000,
    "observacion": "ROLLO",
    "estado": "Cumplido"
  },
  {
    "area": "Toalla",
    "fechaSolicitud": "2026-12-03",
    "pedido": "Sin N°",
    "marquilla": "SOLO MEDIDA",
    "medida": "60x120",
    "lote": "",
    "fechaProgramada": "2026-12-03",
    "presentacion": "Cortadas",
    "prioridad": "Normal",
    "cantidadSolicitada": 1000,
    "cantidadRealizada": 1000,
    "observacion": "CORTADAS",
    "estado": "Cumplido"
  },
  {
    "area": "Toalla",
    "fechaSolicitud": "2026-12-03",
    "pedido": "3491",
    "marquilla": "SOLO MEDIDA",
    "medida": "70x120",
    "lote": "",
    "fechaProgramada": "2026-12-03",
    "presentacion": "Cortadas",
    "prioridad": "Normal",
    "cantidadSolicitada": 500,
    "cantidadRealizada": 1000,
    "observacion": "CORTADAS — Producidas 1.000 uds (solicitadas 500)",
    "estado": "Cumplido"
  },
  {
    "area": "Toalla",
    "fechaSolicitud": "2026-12-03",
    "pedido": "LINEA",
    "marquilla": "TELARY",
    "medida": "70x120",
    "lote": "",
    "fechaProgramada": "2026-12-03",
    "presentacion": "Cortadas",
    "prioridad": "Normal",
    "cantidadSolicitada": 200,
    "cantidadRealizada": 200,
    "observacion": "CORTADAS",
    "estado": "Cumplido"
  },
  {
    "area": "Toalla",
    "fechaSolicitud": "2026-12-03",
    "pedido": "3493",
    "marquilla": "SOLO MEDIDA",
    "medida": "70x140",
    "lote": "",
    "fechaProgramada": "2026-12-03",
    "presentacion": "Cortadas",
    "prioridad": "Normal",
    "cantidadSolicitada": 3000,
    "cantidadRealizada": 3000,
    "observacion": "CORTADAS",
    "estado": "Cumplido"
  },
  {
    "area": "Toalla",
    "fechaSolicitud": "2026-12-03",
    "pedido": "3493",
    "marquilla": "SOLO MEDIDA",
    "medida": "50x80",
    "lote": "",
    "fechaProgramada": "2026-12-03",
    "presentacion": "Cortadas",
    "prioridad": "Normal",
    "cantidadSolicitada": 2000,
    "cantidadRealizada": 2000,
    "observacion": "CORTADAS",
    "estado": "Cumplido"
  },
  {
    "area": "Hamaca",
    "fechaSolicitud": "2026-12-02",
    "pedido": "LINEA",
    "marquilla": "FUNDA 250 HILOS",
    "medida": "50x90",
    "lote": "",
    "fechaProgramada": "2026-12-02",
    "presentacion": "Cortadas",
    "prioridad": "Normal",
    "cantidadSolicitada": 20,
    "cantidadRealizada": 20,
    "observacion": "CORTADAS",
    "estado": "Cumplido"
  },
  {
    "area": "Hamaca",
    "fechaSolicitud": "2026-12-02",
    "pedido": "LINEA",
    "marquilla": "DUVET SENCILLO",
    "medida": "100x190",
    "lote": "",
    "fechaProgramada": "2026-12-02",
    "presentacion": "Cortadas",
    "prioridad": "Normal",
    "cantidadSolicitada": 20,
    "cantidadRealizada": 20,
    "observacion": "CORTADAS",
    "estado": "Cumplido"
  },
  {
    "area": "Hamaca",
    "fechaSolicitud": "2026-12-02",
    "pedido": "LINEA",
    "marquilla": "DUVET DOBLE",
    "medida": "140x190",
    "lote": "",
    "fechaProgramada": "2026-12-02",
    "presentacion": "Cortadas",
    "prioridad": "Normal",
    "cantidadSolicitada": 10,
    "cantidadRealizada": 10,
    "observacion": "CORTADAS",
    "estado": "Cumplido"
  },
  {
    "area": "Hamaca",
    "fechaSolicitud": "2026-12-02",
    "pedido": "LINEA",
    "marquilla": "JUEGO SABANA QUEEN",
    "medida": "160x190x35",
    "lote": "",
    "fechaProgramada": "2026-12-02",
    "presentacion": "Cortadas",
    "prioridad": "Normal",
    "cantidadSolicitada": 30,
    "cantidadRealizada": 30,
    "observacion": "CORTADAS",
    "estado": "Cumplido"
  },
  {
    "area": "Hamaca",
    "fechaSolicitud": "2026-12-02",
    "pedido": "LINEA",
    "marquilla": "JUEGO SABANA KING",
    "medida": "200x200x35",
    "lote": "",
    "fechaProgramada": "2026-12-02",
    "presentacion": "Cortadas",
    "prioridad": "Normal",
    "cantidadSolicitada": 20,
    "cantidadRealizada": 20,
    "observacion": "CORTADAS",
    "estado": "Cumplido"
  },
  {
    "area": "Hamaca",
    "fechaSolicitud": "2026-12-02",
    "pedido": "LINEA",
    "marquilla": "DUVET KING",
    "medida": "200x200",
    "lote": "",
    "fechaProgramada": "2026-12-02",
    "presentacion": "Cortadas",
    "prioridad": "Normal",
    "cantidadSolicitada": 20,
    "cantidadRealizada": 20,
    "observacion": "CORTADAS",
    "estado": "Cumplido"
  },
  {
    "area": "Hamaca",
    "fechaSolicitud": "2026-12-02",
    "pedido": "LINEA",
    "marquilla": "PROTECTOR DE ALMOHADA",
    "medida": "50x70",
    "lote": "",
    "fechaProgramada": "2026-12-02",
    "presentacion": "Cortadas",
    "prioridad": "Normal",
    "cantidadSolicitada": 200,
    "cantidadRealizada": 300,
    "observacion": "CORTADAS — Producidas 300 uds (solicitadas 200)",
    "estado": "Cumplido"
  },
  {
    "area": "Hamaca",
    "fechaSolicitud": "2026-12-04",
    "pedido": "LOTE",
    "marquilla": "BRH30-28",
    "medida": "",
    "lote": "046233826",
    "fechaProgramada": "2026-12-04",
    "presentacion": "Cortadas",
    "prioridad": "Normal",
    "cantidadSolicitada": 360,
    "cantidadRealizada": 0,
    "observacion": "",
    "estado": "Pendiente"
  },
  {
    "area": "Hamaca",
    "fechaSolicitud": "2026-12-04",
    "pedido": "LOTE",
    "marquilla": "BRH35-28",
    "medida": "",
    "lote": "046333826",
    "fechaProgramada": "2026-12-04",
    "presentacion": "Cortadas",
    "prioridad": "Normal",
    "cantidadSolicitada": 50,
    "cantidadRealizada": 0,
    "observacion": "",
    "estado": "Pendiente"
  },
  {
    "area": "Hamaca",
    "fechaSolicitud": "2026-12-04",
    "pedido": "LOTE",
    "marquilla": "ALR35-28",
    "medida": "",
    "lote": "043734126",
    "fechaProgramada": "2026-12-07",
    "presentacion": "Cortadas",
    "prioridad": "Normal",
    "cantidadSolicitada": 200,
    "cantidadRealizada": 0,
    "observacion": "",
    "estado": "Pendiente"
  },
  {
    "area": "Hamaca",
    "fechaSolicitud": "2026-12-04",
    "pedido": "LOTE",
    "marquilla": "BRH40-28",
    "medida": "",
    "lote": "046434126",
    "fechaProgramada": "2026-12-07",
    "presentacion": "Cortadas",
    "prioridad": "Normal",
    "cantidadSolicitada": 150,
    "cantidadRealizada": 0,
    "observacion": "",
    "estado": "Pendiente"
  },
  {
    "area": "Hamaca",
    "fechaSolicitud": "2026-12-04",
    "pedido": "LOTE",
    "marquilla": "CUV21W-28",
    "medida": "",
    "lote": "038034326",
    "fechaProgramada": "2026-12-09",
    "presentacion": "Cortadas",
    "prioridad": "Normal",
    "cantidadSolicitada": 100,
    "cantidadRealizada": 0,
    "observacion": "",
    "estado": "Pendiente"
  },
  {
    "area": "Hamaca",
    "fechaSolicitud": "2026-12-04",
    "pedido": "LOTE",
    "marquilla": "BRH40-48",
    "medida": "",
    "lote": "046534326",
    "fechaProgramada": "2026-12-09",
    "presentacion": "Cortadas",
    "prioridad": "Normal",
    "cantidadSolicitada": 50,
    "cantidadRealizada": 0,
    "observacion": "",
    "estado": "Pendiente"
  },
  {
    "area": "Hamaca",
    "fechaSolicitud": "2026-12-04",
    "pedido": "LOTE",
    "marquilla": "CUV21W-48",
    "medida": "",
    "lote": "046634426",
    "fechaProgramada": "2026-12-10",
    "presentacion": "Cortadas",
    "prioridad": "Normal",
    "cantidadSolicitada": 150,
    "cantidadRealizada": 0,
    "observacion": "",
    "estado": "Pendiente"
  },
  {
    "area": "Hamaca",
    "fechaSolicitud": "2026-12-04",
    "pedido": "LOTE",
    "marquilla": "CUV21-1",
    "medida": "",
    "lote": "035334426",
    "fechaProgramada": "2026-12-10",
    "presentacion": "Cortadas",
    "prioridad": "Normal",
    "cantidadSolicitada": 150,
    "cantidadRealizada": 0,
    "observacion": "CODIGO",
    "estado": "Pendiente"
  },
  {
    "area": "Hamaca",
    "fechaSolicitud": "2026-12-04",
    "pedido": "LOTE",
    "marquilla": "MOH35-X1",
    "medida": "",
    "lote": "046734526",
    "fechaProgramada": "2026-12-11",
    "presentacion": "Cortadas",
    "prioridad": "Normal",
    "cantidadSolicitada": 300,
    "cantidadRealizada": 0,
    "observacion": "",
    "estado": "Pendiente"
  },
  {
    "area": "Hamaca",
    "fechaSolicitud": "2026-12-04",
    "pedido": "LOTE",
    "marquilla": "CUV18-X1",
    "medida": "",
    "lote": "046834526",
    "fechaProgramada": "2026-12-11",
    "presentacion": "Cortadas",
    "prioridad": "Normal",
    "cantidadSolicitada": 400,
    "cantidadRealizada": 0,
    "observacion": "CODIGO",
    "estado": "Pendiente"
  },
  {
    "area": "Hamaca",
    "fechaSolicitud": "2026-12-04",
    "pedido": "LOTE",
    "marquilla": "MOH40-27",
    "medida": "",
    "lote": "046033926",
    "fechaProgramada": "2026-12-05",
    "presentacion": "Cortadas",
    "prioridad": "Prioridad",
    "cantidadSolicitada": 400,
    "cantidadRealizada": 0,
    "observacion": "NUEVA",
    "estado": "Pendiente"
  },
  {
    "area": "Hamaca",
    "fechaSolicitud": "2026-12-04",
    "pedido": "LOTE",
    "marquilla": "CUV21-27",
    "medida": "",
    "lote": "046133926",
    "fechaProgramada": "2026-12-05",
    "presentacion": "Cortadas",
    "prioridad": "Prioridad",
    "cantidadSolicitada": 300,
    "cantidadRealizada": 0,
    "observacion": "NUEVA",
    "estado": "Pendiente"
  },
  {
    "area": "Hamaca",
    "fechaSolicitud": "2026-12-04",
    "pedido": "LOTE",
    "marquilla": "FOR35-X1",
    "medida": "",
    "lote": "046934626",
    "fechaProgramada": "2026-12-12",
    "presentacion": "Cortadas",
    "prioridad": "Normal",
    "cantidadSolicitada": 250,
    "cantidadRealizada": 0,
    "observacion": "",
    "estado": "Pendiente"
  },
  {
    "area": "Hamaca",
    "fechaSolicitud": "2026-12-04",
    "pedido": "LOTE",
    "marquilla": "CUV14W-13",
    "medida": "",
    "lote": "039834626",
    "fechaProgramada": "2026-12-12",
    "presentacion": "Cortadas",
    "prioridad": "Normal",
    "cantidadSolicitada": 100,
    "cantidadRealizada": 0,
    "observacion": "CODIGO",
    "estado": "Pendiente"
  },
  {
    "area": "Hamaca",
    "fechaSolicitud": "2026-12-04",
    "pedido": "LOTE",
    "marquilla": "CUV14W-48",
    "medida": "",
    "lote": "047034826",
    "fechaProgramada": "2026-12-14",
    "presentacion": "Cortadas",
    "prioridad": "Normal",
    "cantidadSolicitada": 100,
    "cantidadRealizada": 0,
    "observacion": "CODIGO",
    "estado": "Pendiente"
  }
];

export const SEED_SOLICITUDES_SIESA_2026: SeedSolicitudSiesa[] = [
  {
    "fechaSolicitud": "2026-07-23",
    "marquillaSolicitada": "MARQUILLA LA SIESTA : UT-X1",
    "fechaCreacion": "2026-07-27",
    "codigoSiesa": "MARQLASIESTAUT-X1",
    "responsable": "COMPRAS-MILADYS YEE",
    "observacion": "",
    "estado": "Creada"
  },
  {
    "fechaSolicitud": "2026-07-23",
    "marquillaSolicitada": "Marquillas tru poncho kids: sbparaña 60*120",
    "fechaCreacion": "2026-07-27",
    "codigoSiesa": "MARQTRUPOCHOSBPARAÑA60*120",
    "responsable": "COMPRAS-MILADYS YEE",
    "observacion": "",
    "estado": "Creada"
  },
  {
    "fechaSolicitud": "2026-07-23",
    "marquillaSolicitada": "Marquillas tru poncho kids: Sbpprincesa 60*120",
    "fechaCreacion": "2026-07-27",
    "codigoSiesa": "ARQTRUPOCHOSBPRINCE60X120CM",
    "responsable": "COMPRAS-MILADYS YEE",
    "observacion": "",
    "estado": "Creada"
  },
  {
    "fechaSolicitud": "2026-07-24",
    "marquillaSolicitada": "MARQUILLA MARK COMERCIAL",
    "fechaCreacion": "2026-07-27",
    "codigoSiesa": "MARQMARKCOMERCIAL",
    "responsable": "COMPRAS-MILADYS YEE",
    "observacion": "",
    "estado": "Creada"
  },
  {
    "fechaSolicitud": "2026-07-29",
    "marquillaSolicitada": "MARQUILLA HAMACA SINU 145*190 80% P.P-20% ALGODÓN",
    "fechaCreacion": "2026-07-30",
    "codigoSiesa": "MARQHSINU80%P.P20ALG145X190",
    "responsable": "COMPRAS-MILADYS YEE",
    "observacion": "",
    "estado": "Creada"
  },
  {
    "fechaSolicitud": "2026-07-29",
    "marquillaSolicitada": "MARQUILLA HAMACA POKER 160*135 80%P.P-20% ALGODÓN",
    "fechaCreacion": "2026-07-30",
    "codigoSiesa": "MARQHPOKER80%P.P20ALG16X135",
    "responsable": "COMPRAS-MILADYS YEE",
    "observacion": "",
    "estado": "Creada"
  },
  {
    "fechaSolicitud": "2026-07-29",
    "marquillaSolicitada": "MARQUILLA HAMACA SINU 145*190 100% ALGODÓN",
    "fechaCreacion": "2026-07-30",
    "codigoSiesa": "MARQHSINU100%ALG145X190",
    "responsable": "COMPRAS-MILADYS YEE",
    "observacion": "",
    "estado": "Creada"
  },
  {
    "fechaSolicitud": "2026-07-29",
    "marquillaSolicitada": "MARQUILLA HAMACA POKER 160*135 100% ALGODÓN",
    "fechaCreacion": "2026-07-30",
    "codigoSiesa": "MARQHPOKER100%ALGO160X135",
    "responsable": "COMPRAS-MILADYS YEE",
    "observacion": "",
    "estado": "Creada"
  },
  {
    "fechaSolicitud": "2026-07-29",
    "marquillaSolicitada": "MARQUILLA HAMACA EXTRA 140*200 80% P.P 20% ALGODÓN",
    "fechaCreacion": "2026-07-30",
    "codigoSiesa": "MARQHEXTRA80%P.P20%ALG140X200",
    "responsable": "COMPRAS-MILADYS YEE",
    "observacion": "",
    "estado": "Creada"
  },
  {
    "fechaSolicitud": "2026-07-29",
    "marquillaSolicitada": "MARQUILLA HAMACA FAMILIAR 160*230 80% P.P 20% ALGODÓN",
    "fechaCreacion": "2026-07-30",
    "codigoSiesa": "MARQHFAMILIAR80%P.P20%ALG160X230",
    "responsable": "COMPRAS-MILADYS YEE",
    "observacion": "",
    "estado": "Creada"
  },
  {
    "fechaSolicitud": "2026-07-30",
    "marquillaSolicitada": "MARQUILLA DUPREE HAMACA METALISA",
    "fechaCreacion": "2026-07-30",
    "codigoSiesa": "MARQDUPREEHMETALISSA240X160",
    "responsable": "COMPRAS-MILADYS YEE",
    "observacion": "",
    "estado": "Creada"
  },
  {
    "fechaSolicitud": "2026-08-05",
    "marquillaSolicitada": "MARQUILLAS JUEGOS DE SABANAS CHASE 100*190",
    "fechaCreacion": "2026-08-11",
    "codigoSiesa": "MARQUSABANASJSCHASE",
    "responsable": "COMPRAS-MILADYS YEE",
    "observacion": "",
    "estado": "Creada"
  },
  {
    "fechaSolicitud": "2026-08-05",
    "marquillaSolicitada": "MARQUILLAS JUEGO DE SABANAS SKYE 100*190",
    "fechaCreacion": "2026-08-11",
    "codigoSiesa": "MARQUSABANASJSSKYE",
    "responsable": "COMPRAS-MILADYS YEE",
    "observacion": "",
    "estado": "Creada"
  },
  {
    "fechaSolicitud": "2026-08-10",
    "marquillaSolicitada": "MARQUILLA LA SIESTA MOH16-X4",
    "fechaCreacion": "2026-08-11",
    "codigoSiesa": "MARQUIMOH16-X4",
    "responsable": "COMPRAS-MILADYS YEE",
    "observacion": "",
    "estado": "Creada"
  },
  {
    "fechaSolicitud": "2026-08-13",
    "marquillaSolicitada": "MARQUILLAS HAMACA PRADO",
    "fechaCreacion": "2026-08-14",
    "codigoSiesa": "MARQHPRADO160X360",
    "responsable": "COMPRAS-MILADYS YEE",
    "observacion": "",
    "estado": "Creada"
  },
  {
    "fechaSolicitud": "2026-08-13",
    "marquillaSolicitada": "COBIJA PIEL DE GANZO",
    "fechaCreacion": "2026-08-14",
    "codigoSiesa": "MARQCOBIJAPIELGANZO180X200",
    "responsable": "COMPRAS-MILADYS YEE",
    "observacion": "",
    "estado": "Creada"
  },
  {
    "fechaSolicitud": "2026-08-19",
    "marquillaSolicitada": "MARQUILLA MARVE NEW DAY TOALLA 60*120",
    "fechaCreacion": "2026-08-20",
    "codigoSiesa": "MARQTOALLAMARVELBRANDNEWDAY60X120",
    "responsable": "COMPRAS-MILADYS YEE",
    "observacion": "",
    "estado": "Creada"
  },
  {
    "fechaSolicitud": "2026-08-19",
    "marquillaSolicitada": "MARQUILLA MARVEL NEW DAY SABANA 150*240",
    "fechaCreacion": "2026-08-20",
    "codigoSiesa": "MARQJSMARVELBRANDNEWDAYSABANA150X240",
    "responsable": "COMPRAS-MILADYS YEE",
    "observacion": "",
    "estado": "Creada"
  },
  {
    "fechaSolicitud": "2026-08-19",
    "marquillaSolicitada": "MARQUILLA MARVEL NEW DAY AJUSTABLE 100*190",
    "fechaCreacion": "2026-08-20",
    "codigoSiesa": "MARQJSMARVELBRANDNEWDAYAJUSTABLE100X190",
    "responsable": "COMPRAS-MILADYS YEE",
    "observacion": "",
    "estado": "Creada"
  },
  {
    "fechaSolicitud": "2026-08-19",
    "marquillaSolicitada": "MARQUILLA MARVEL NEW DAY FUNFA 50*70",
    "fechaCreacion": "2026-08-20",
    "codigoSiesa": "MARQJSMARVELBRANDNEWDAYFUNDA50X70",
    "responsable": "COMPRAS-MILADYS YEE",
    "observacion": "",
    "estado": "Creada"
  },
  {
    "fechaSolicitud": "2026-08-19",
    "marquillaSolicitada": "MARQUILLA MARVEL NEW DAY COJIN 45*45",
    "fechaCreacion": "2026-08-20",
    "codigoSiesa": "MARQMARVELBRANDNEWDAYCOJIN45X45",
    "responsable": "COMPRAS-MILADYS YEE",
    "observacion": "",
    "estado": "Creada"
  },
  {
    "fechaSolicitud": "2026-08-19",
    "marquillaSolicitada": "MARQUILLA QEFRUTAS GRUMA 35*60",
    "fechaCreacion": "2026-08-20",
    "codigoSiesa": "MARQQEFRUTASGRUMA35X60",
    "responsable": "COMPRAS-MILADYS YEE",
    "observacion": "",
    "estado": "Creada"
  },
  {
    "fechaSolicitud": "2026-08-19",
    "marquillaSolicitada": "MARQUILLA QEUTENSILIO GRUMA 35*60",
    "fechaCreacion": "2026-08-20",
    "codigoSiesa": "MARQQEUTENSILIOGRUMA35X60",
    "responsable": "COMPRAS-MILADYS YEE",
    "observacion": "",
    "estado": "Creada"
  },
  {
    "fechaSolicitud": "2026-08-19",
    "marquillaSolicitada": "MARQUILLA TATENAS GRUMA 70*140",
    "fechaCreacion": "2026-08-20",
    "codigoSiesa": "MARQTATENASGRUMA70X140",
    "responsable": "COMPRAS-MILADYS YEE",
    "observacion": "",
    "estado": "Creada"
  },
  {
    "fechaSolicitud": "2026-08-19",
    "marquillaSolicitada": "MARQQUILLA DOMINO SENCILLO GRUMA 140*205",
    "fechaCreacion": "2026-08-20",
    "codigoSiesa": "MARQDOMINOGRUMA140*205",
    "responsable": "COMPRAS-MILADYS YEE",
    "observacion": "",
    "estado": "Creada"
  },
  {
    "fechaSolicitud": "2026-08-24",
    "marquillaSolicitada": "MARQUILLA BOLSO LONA 29*33",
    "fechaCreacion": "2026-08-24",
    "codigoSiesa": "MARQMARVELBOLSOLONA29*33",
    "responsable": "COMPRAS-MILADYS YEE",
    "observacion": "",
    "estado": "Creada"
  },
  {
    "fechaSolicitud": "2026-09-01",
    "marquillaSolicitada": "MARQUILLA SETX2 STNAVIDAD 35*60",
    "fechaCreacion": "2026-09-02",
    "codigoSiesa": "MARQSTNAVIDADX2-35X60",
    "responsable": "COMPRAS-MILADYS YEE",
    "observacion": "",
    "estado": "Creada"
  },
  {
    "fechaSolicitud": "2026-09-01",
    "marquillaSolicitada": "MARQUILLA MNAVIDAD 35*60",
    "fechaCreacion": "2026-09-02",
    "codigoSiesa": "MARQMNAVIDAD35X60",
    "responsable": "COMPRAS-MILADYS YEE",
    "observacion": "",
    "estado": "Creada"
  },
  {
    "fechaSolicitud": "2026-09-01",
    "marquillaSolicitada": "MARQUILLA KCHRISTMAS 50*80",
    "fechaCreacion": "2026-09-02",
    "codigoSiesa": "MARQKCHRISTMAS50X80",
    "responsable": "COMPRAS-MILADYS YEE",
    "observacion": "",
    "estado": "Creada"
  },
  {
    "fechaSolicitud": "2026-09-01",
    "marquillaSolicitada": "MARQUILLA LA SIESTA CUV14-33",
    "fechaCreacion": "2026-09-02",
    "codigoSiesa": "MARQCUV14-33",
    "responsable": "COMPRAS-MILADYS YEE",
    "observacion": "",
    "estado": "Creada"
  },
  {
    "fechaSolicitud": "2026-09-01",
    "marquillaSolicitada": "MARQUILLA LA SIESTA CUV 14-22",
    "fechaCreacion": "2026-09-02",
    "codigoSiesa": "MARQCUV14-22",
    "responsable": "COMPRAS-MILADYS YEE",
    "observacion": "",
    "estado": "Creada"
  },
  {
    "fechaSolicitud": "2026-09-02",
    "marquillaSolicitada": "MARQUILLA LA SIESTA MOH30-14",
    "fechaCreacion": "",
    "codigoSiesa": "",
    "responsable": "COMPRAS-MILADYS YEE",
    "observacion": "la señora miladys pidio comfirmacion si las habian creado , y el miercoles 16 de sep cpnfirmo jean benitez que si",
    "estado": "Pendiente"
  },
  {
    "fechaSolicitud": "2026-09-02",
    "marquillaSolicitada": "MARQUILLA LA SIESTA MOH30-19",
    "fechaCreacion": "",
    "codigoSiesa": "",
    "responsable": "COMPRAS-MILADYS YEE",
    "observacion": "",
    "estado": "Pendiente"
  },
  {
    "fechaSolicitud": "2026-09-02",
    "marquillaSolicitada": "MARQUILLA LA SIESTA BRH35-14",
    "fechaCreacion": "",
    "codigoSiesa": "",
    "responsable": "COMPRAS-MILADYS YEE",
    "observacion": "",
    "estado": "Pendiente"
  },
  {
    "fechaSolicitud": "2026-09-02",
    "marquillaSolicitada": "MARQUILLA LA SIESTA BRH35-48",
    "fechaCreacion": "",
    "codigoSiesa": "",
    "responsable": "COMPRAS-MILADYS YEE",
    "observacion": "",
    "estado": "Pendiente"
  },
  {
    "fechaSolicitud": "2026-09-02",
    "marquillaSolicitada": "MARQUILLA LA SIESTA MOH35-19",
    "fechaCreacion": "",
    "codigoSiesa": "",
    "responsable": "COMPRAS-MILADYS YEE",
    "observacion": "",
    "estado": "Pendiente"
  },
  {
    "fechaSolicitud": "2026-09-02",
    "marquillaSolicitada": "HAMACA DE SEGUNDA 180*240",
    "fechaCreacion": "",
    "codigoSiesa": "",
    "responsable": "COMPRAS-MILADYS YEE",
    "observacion": "",
    "estado": "Pendiente"
  },
  {
    "fechaSolicitud": "2026-09-02",
    "marquillaSolicitada": "HAMACA DE SEGUNDA 160*210",
    "fechaCreacion": "",
    "codigoSiesa": "",
    "responsable": "COMPRAS-MILADYS YEE",
    "observacion": "",
    "estado": "Pendiente"
  },
  {
    "fechaSolicitud": "2026-09-02",
    "marquillaSolicitada": "HAMACA DE SEGUNDA 225*160",
    "fechaCreacion": "",
    "codigoSiesa": "",
    "responsable": "COMPRAS-MILADYS YEE",
    "observacion": "",
    "estado": "Pendiente"
  },
  {
    "fechaSolicitud": "2026-09-03",
    "marquillaSolicitada": "SOLO MEDIDAS TELARY",
    "fechaCreacion": "2026-09-04",
    "codigoSiesa": "MARQSOLOMEDIDAS38*62",
    "responsable": "COMPRAS-MILADYS YEE",
    "observacion": "",
    "estado": "Creada"
  },
  {
    "fechaSolicitud": "2026-09-07",
    "marquillaSolicitada": "HAMACA DE SEGUNDA 145*195",
    "fechaCreacion": "2026-08-09",
    "codigoSiesa": "Ítems: 24467 MARQHSEGUNDA140X200",
    "responsable": "SISTEMAS",
    "observacion": "",
    "estado": "Creada"
  },
  {
    "fechaSolicitud": "2026-09-07",
    "marquillaSolicitada": "HAMACA DE SEGUNDA 140*200",
    "fechaCreacion": "2026-08-09",
    "codigoSiesa": "Ítems: 24466 MARQHSEGUNDA145X195",
    "responsable": "SISTEMAS",
    "observacion": "",
    "estado": "Creada"
  },
  {
    "fechaSolicitud": "2026-09-17",
    "marquillaSolicitada": "HAMACA ALMOHADA 50*70",
    "fechaCreacion": "2026-09-17",
    "codigoSiesa": "MARQALMOTELARY50X70",
    "responsable": "SISTEMAS",
    "observacion": "",
    "estado": "Creada"
  },
  {
    "fechaSolicitud": "2026-09-18",
    "marquillaSolicitada": "HAMACA ALMOHADA 50*80",
    "fechaCreacion": "2026-09-18",
    "codigoSiesa": "MARQALMOTELARY50*80",
    "responsable": "SISTEMAS",
    "observacion": "",
    "estado": "Creada"
  },
  {
    "fechaSolicitud": "2026-09-22",
    "marquillaSolicitada": "AJUSTABLE TELARY 90X190X26",
    "fechaCreacion": "2026-09-23",
    "codigoSiesa": "MARQAJU90X190X26",
    "responsable": "SISTEMAS",
    "observacion": "",
    "estado": "Creada"
  },
  {
    "fechaSolicitud": "2026-09-22",
    "marquillaSolicitada": "AJUSTABLE TELARY 90X190X26",
    "fechaCreacion": "2026-09-23",
    "codigoSiesa": "MARQAJU90X190X16",
    "responsable": "SISTEMAS",
    "observacion": "",
    "estado": "Creada"
  },
  {
    "fechaSolicitud": "2026-09-22",
    "marquillaSolicitada": "SABANA PLANA TELARY 230X150",
    "fechaCreacion": "2026-09-23",
    "codigoSiesa": "MARQSABPL230X150",
    "responsable": "SISTEMAS",
    "observacion": "",
    "estado": "Creada"
  },
  {
    "fechaSolicitud": "2026-09-23",
    "marquillaSolicitada": "CUV14W-16",
    "fechaCreacion": "2026-09-23",
    "codigoSiesa": "MARQCUV14W-16",
    "responsable": "SISTEMAS",
    "observacion": "",
    "estado": "Creada"
  },
  {
    "fechaSolicitud": "2026-09-23",
    "marquillaSolicitada": "CUV14W-14",
    "fechaCreacion": "2026-09-23",
    "codigoSiesa": "MARQCUV14W-17",
    "responsable": "SISTEMAS",
    "observacion": "",
    "estado": "Creada"
  },
  {
    "fechaSolicitud": "2026-09-23",
    "marquillaSolicitada": "CUV14W-38",
    "fechaCreacion": "2026-09-23",
    "codigoSiesa": "MARQCUV14W-18",
    "responsable": "SISTEMAS",
    "observacion": "",
    "estado": "Creada"
  },
  {
    "fechaSolicitud": "2026-09-23",
    "marquillaSolicitada": "BRH30-14",
    "fechaCreacion": "2026-09-23",
    "codigoSiesa": "MARQCUV14W-19",
    "responsable": "SISTEMAS",
    "observacion": "",
    "estado": "Creada"
  },
  {
    "fechaSolicitud": "2026-09-23",
    "marquillaSolicitada": "BRH30-38",
    "fechaCreacion": "2026-09-23",
    "codigoSiesa": "MARQCUV14W-20",
    "responsable": "SISTEMAS",
    "observacion": "",
    "estado": "Creada"
  },
  {
    "fechaSolicitud": "2026-09-23",
    "marquillaSolicitada": "BRH30-28",
    "fechaCreacion": "2026-09-23",
    "codigoSiesa": "MARQCUV14W-21",
    "responsable": "SISTEMAS",
    "observacion": "",
    "estado": "Creada"
  },
  {
    "fechaSolicitud": "2026-09-23",
    "marquillaSolicitada": "BRH35-14",
    "fechaCreacion": "2026-09-23",
    "codigoSiesa": "MARQCUV14W-22",
    "responsable": "SISTEMAS",
    "observacion": "",
    "estado": "Creada"
  },
  {
    "fechaSolicitud": "2026-09-23",
    "marquillaSolicitada": "BRH40-14",
    "fechaCreacion": "2026-09-23",
    "codigoSiesa": "MARQCUV14W-23",
    "responsable": "SISTEMAS",
    "observacion": "",
    "estado": "Creada"
  },
  {
    "fechaSolicitud": "2026-09-23",
    "marquillaSolicitada": "BRH40-16",
    "fechaCreacion": "2026-09-23",
    "codigoSiesa": "MARQCUV14W-24",
    "responsable": "SISTEMAS",
    "observacion": "",
    "estado": "Creada"
  },
  {
    "fechaSolicitud": "2026-09-23",
    "marquillaSolicitada": "BRH40-28",
    "fechaCreacion": "2026-09-23",
    "codigoSiesa": "MARQCUV14W-25",
    "responsable": "SISTEMAS",
    "observacion": "",
    "estado": "Creada"
  },
  {
    "fechaSolicitud": "2026-09-23",
    "marquillaSolicitada": "MOH30-X3",
    "fechaCreacion": "2026-09-23",
    "codigoSiesa": "MARQCUV14W-26",
    "responsable": "SISTEMAS",
    "observacion": "",
    "estado": "Creada"
  },
  {
    "fechaSolicitud": "2026-09-23",
    "marquillaSolicitada": "TRU PONCHO KIDS Sbpavengers 60X120",
    "fechaCreacion": "2026-09-23",
    "codigoSiesa": "MARQTRUPONCHOSBVAVENGERS",
    "responsable": "SISTEMAS",
    "observacion": "",
    "estado": "Creada"
  },
  {
    "fechaSolicitud": "2026-09-29",
    "marquillaSolicitada": "numero 7 SIN MEDIDAD NI COMPOSICION",
    "fechaCreacion": "2026-09-30",
    "codigoSiesa": "MARQNUMERO7",
    "responsable": "SISTEMAS",
    "observacion": "",
    "estado": "Creada"
  }
];
