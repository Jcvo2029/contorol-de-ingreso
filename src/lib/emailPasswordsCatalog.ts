// Catálogo oficial de contraseñas de correos corporativos (Formato 02-048 Departamento de Sistemas - CONTEX S.A.S.)

export interface EmailPasswordEntry {
  email: string;
  name: string;
  password: string;
  note?: string;
}

export const EMAIL_PASSWORDS_CATALOG: EmailPasswordEntry[] = [
  // Asistente Gerencia / Portal / Telary
  { email: 'tesoreria@contexsas.com', name: 'Jannifer Hennessey', password: 'Testes1!++' },
  { email: 'calidad@contexsas.com', name: 'Jannifer Hennessey', password: 'Calcal1!++' },
  { email: 'notificaciones@contexsas.com', name: 'Portal Contex', password: 'Crmcontex2024$' },
  { email: 'export@contexsas.com', name: 'Telary Home', password: 'Telary2026++' },

  // Sistemas
  { email: 'soportesiesa@contexsas.com', name: 'Jan Benitez', password: 'Siesa1!++' },
  { email: 'auxsistemas@contexsas.com', name: 'Juan Villalobos', password: 'Auxsist1!++' },

  // Ventas / Comercio Exterior / Comercial
  { email: 'ventas@contexsas.com', name: 'Diana Gonzalez', password: 'Venta20261!++' },
  { email: 'auxventas@contexsas.com', name: 'Jesica Garcia', password: 'Auxvauxv1!++' },
  { email: 'auxventas2@contexsas.com', name: 'Maria Molina', password: 'Auxvauxv1!++' },
  { email: 'comercioexterior@contexsas.com', name: 'Maria Molina', password: 'Cextcext1!++26' },
  { email: 'comercial@contexsas.com', name: 'Leidy Camargo', password: 'Contex2024ventas+' },

  // Contabilidad / Facturación
  { email: 'asistentecontable@contexsas.com', name: 'Jeremy Carmona', password: 'Acontasc1!++' },
  { email: 'contabilidad@contexsas.com', name: 'Alexandra Mercado', password: 'Concon1!++' },
  { email: 'contador@contexsas.com', name: 'Angelica Barrios', password: 'Concon1!++' },
  { email: 'auxcontabilidad@contexsas.com', name: 'Marleidys Orozco', password: 'Aux3aux3!++' },
  { email: 'facturacion@contexsas.com', name: 'Mauricio Zapata', password: 'Factfac1!++' },

  // Diseño
  { email: 'wendy.caro@contexsas.com', name: 'Wendy Caro', password: 'Wecwec1!++', note: 'Uso Disney' },
  { email: 'disenador@contexsas.com', name: 'Wendy Caro', password: 'Disdis1!++', note: 'Uso corporativo' },
  { email: 'disenador3@contexsas.com', name: 'Bryan Jimenez', password: 'Disdis1!++' },

  // Cartera / Compras / Archivos
  { email: 'cartera@contexsas.com', name: 'Patricia Rangel', password: 'Carcar1!++' },
  { email: 'auxcartera@contexsas.com', name: 'Maria Jimenez', password: 'Auxaux1!++' },
  { email: 'compras@contexsas.com', name: 'Miladys Yee', password: 'Comcom1!++' },
  { email: 'archivos@contexsas.com', name: 'Erika Valera', password: 'Archarc1!++' },

  // Mantenimiento / Almacén / Inventarios / Maquila
  { email: 'tecnicotextil@contexsas.com', name: 'Miguel Fuquene', password: 'Tectect1!++' },
  { email: 'almacen@contexsas.com', name: 'Erika Brochero', password: 'Almalm1!++' },
  { email: 'inventarios@contexsas.com', name: 'Alex Ahumada', password: 'Invinv1!++' },
  { email: 'kcardenas@contexsas.com', name: 'Kelly Cardenas', password: 'Maqmaq1!++' },

  // SST
  { email: 'comitedeconvivencialaboral@contexsas.com', name: 'Yeison Muñoz', password: 'Cocolab1!++' },
  { email: 'sst@contexsas.com', name: 'Yeison Muñoz', password: 'Ssosso1!++' },

  // Despachos
  { email: 'despachos@contexsas.com', name: 'Yonnier Barraza', password: 'Desdes1!++' },
  { email: 'asistentedespachos@contexsas.com', name: 'Nasyerlis Roa', password: 'Desdes1!++' },
  { email: 'asistentedespachos1@contexsas.com', name: 'Astrid Mendoza', password: 'Auxd1!++26' },

  // Planta / Producción / Acabado / Logística / Crudo / Tintorería / Calidad / Telares / Vigilancia
  { email: 'acabadotoalla@contexsas.com', name: 'Mario Gonzalez', password: 'Toallas2026+' },
  { email: 'auxacabado@contexsas.com', name: 'Joiser Zarache', password: 'Auxaux1!++' },
  { email: 'auxhamacas@contexsas.com', name: 'Iris Villalba', password: 'Ahamaca20261!++' },
  { email: 'estampado@contexsas.com', name: 'Estampado', password: 'Estest1!++' },
  { email: 'produccion@contexsas.com', name: 'Juan Carlos Fernandez', password: 'Concon1!++' },
  { email: 'logistica@contexsas.com', name: 'July Marcela Figueredo', password: 'Planta2026+!!' },
  { email: 'crudo@contexsas.com', name: 'Edmar Lopez', password: 'Crudo2026++' },
  { email: 'tintoreria@contexsas.com', name: 'Edmar Lopez', password: 'Tintin1!++2026' },
  { email: 'inspectorcalidad@contexsas.com', name: 'Daniela Avila', password: 'Incalincal1!++' },
  { email: 'coordinadordeproduccion@contexsas.com', name: 'Yocelin Peñaloza', password: 'Coocoo1!++' },
  { email: 'telares@contexsas.com', name: 'Alex Saavedra', password: 'Teltel1!++26' },
  { email: 'jonathanarcon@contexsas.com', name: 'Jhonatan Arcon', password: 'Jarcon2026++' },
  { email: 'alfredovasquez@contexsas.com', name: 'Alfredo Vasquez', password: 'Avasquez2026++' },
  { email: 'vigilancia@contexsas.com', name: 'Vigilancia', password: 'Vigvig1!++' },

  // Bogotá / Vendedores / Otros
  { email: 'auxlogistica@contexsas.com', name: 'Laura Becerra', password: 'Bogota*2026++' },
  { email: 'licitaciones@contexsas.com', name: 'Natalia Perez', password: 'Licbog1!++' },
  { email: 'comercial1@contexsas.com', name: 'Claudia Montes', password: 'Ventas2024+com1' },
  { email: 'comercial.pasto@contexsas.com', name: 'Karina Saldaña', password: 'Paspas1!++' },
  { email: 'comercialcordoba@contexsas.com', name: 'Francisco Tovar', password: 'Comcord1!++' },
  { email: 'aecheverria@contexsas.com', name: 'Armando Echeverria', password: 'Comcaribe1!++' },
];

function normText(s?: string): string {
  return (s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Resolves the corporate email password(s) for a person by matching their email(s)
 * first, or falling back to their normalized full name.
 */
export function findEmailPasswordForPersona(
  personaName?: string,
  personaEmails?: string
): { password: string; matchedEmail?: string } | null {
  const emailList = (personaEmails || '')
    .replace(/\[Inactivo\]/gi, '')
    .split(/[,;\s]+/)
    .map((e) => e.trim().toLowerCase())
    .filter((e) => e.includes('@'));

  // 1. Match directly by any email assigned to the person
  const emailMatches: EmailPasswordEntry[] = [];
  for (const em of emailList) {
    const found = EMAIL_PASSWORDS_CATALOG.find((entry) => entry.email.toLowerCase() === em);
    if (found && !emailMatches.some((x) => x.email === found.email)) {
      emailMatches.push(found);
    }
  }

  if (emailMatches.length === 1) {
    return { password: emailMatches[0].password, matchedEmail: emailMatches[0].email };
  }
  if (emailMatches.length > 1) {
    const combined = emailMatches
      .map((m) => `${m.email.split('@')[0]}: ${m.password}`)
      .join(' | ');
    return { password: combined, matchedEmail: emailMatches.map((m) => m.email).join(', ') };
  }

  // 2. Fallback: match by normalized person name (exact or token overlap for 2+ words)
  const nameNorm = normText(personaName);
  if (!nameNorm) return null;

  const nameMatches = EMAIL_PASSWORDS_CATALOG.filter((entry) => {
    const eNorm = normText(entry.name);
    if (eNorm === nameNorm) return true;
    const eTokens = eNorm.split(' ').filter((t) => t.length > 1);
    const pTokens = nameNorm.split(' ').filter((t) => t.length > 1);
    if (eTokens.length >= 2 && pTokens.length >= 2) {
      return eTokens.every((t) => pTokens.includes(t)) || pTokens.every((t) => eTokens.includes(t));
    }
    return false;
  });

  if (nameMatches.length === 1) {
    return { password: nameMatches[0].password, matchedEmail: nameMatches[0].email };
  }
  if (nameMatches.length > 1) {
    const combined = nameMatches
      .map((m) => `${m.email.split('@')[0]}: ${m.password}`)
      .join(' | ');
    return { password: combined, matchedEmail: nameMatches.map((m) => m.email).join(', ') };
  }

  return null;
}

