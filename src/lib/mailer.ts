import fs from 'fs';
import path from 'path';
import nodemailer from 'nodemailer';
import type { Attachment } from 'nodemailer/lib/mailer';
import { findEmailPasswordForPersona } from '@/lib/emailPasswordsCatalog';

const LOGO_CID = 'logo-contex@contexsas.com';

let cachedLogoBuffer: Buffer | null | undefined;
function getContexWhiteLogoAttachment(): Attachment | null {
  try {
    if (cachedLogoBuffer === undefined) {
      const logoPath = path.join(process.cwd(), 'public', 'img', 'logo-contexsas-white.png');
      cachedLogoBuffer = fs.existsSync(logoPath) ? fs.readFileSync(logoPath) : null;
    }
    if (!cachedLogoBuffer) return null;
    return {
      filename: 'logo-contexsas-white.png',
      content: cachedLogoBuffer,
      contentType: 'image/png',
      cid: LOGO_CID,
    };
  } catch {
    return null;
  }
}

export interface AprobacionEmailItem {
  referencia: string;
  medida?: string;
  imagenMuestra?: string | null;
}

export interface AprobacionVentasEmailPayload {
  to: string;
  aprobadorNombre: string;
  consecutivo: string;
  fecha: string;
  items: AprobacionEmailItem[];
  observacion?: string;
  creadoPor?: string;
  approvalUrl: string;
}

export interface SolicitudSiesaEmailItem {
  marquilla: string;
  medida?: string;
  descripcion?: string;
  sugerencia?: string;
}

export interface SolicitudSiesaEmailPayload {
  to: string;
  responsable: string;
  fechaSolicitud: string;
  marquillaSolicitada?: string;
  medida?: string;
  descripcion?: string;
  sugerenciaSiesa?: string;
  observacion?: string;
  items?: SolicitudSiesaEmailItem[];
  creadoPor?: string;
}

export function getSmtpConfig() {
  const host = (process.env.SMTP_HOST || 'mail.contexsas.com').trim();
  const port = Number(process.env.SMTP_PORT || '465') || 465;
  const secure =
    process.env.SMTP_SECURE !== undefined
      ? process.env.SMTP_SECURE.toLowerCase() === 'true'
      : port === 465;
  const user = (process.env.SMTP_USER || 'archivos@contexsas.com').trim();
  const pass =
    process.env.SMTP_PASS || findEmailPasswordForPersona(undefined, user)?.password || '';
  const fromName = (process.env.SMTP_FROM_NAME || 'Control de Marquillas - CONTEX S.A.S.').trim();
  const fromEmail = (process.env.SMTP_FROM_EMAIL || user).trim();
  const rejectUnauthorized =
    (process.env.SMTP_TLS_REJECT_UNAUTHORIZED || 'true').toLowerCase() !== 'false';

  const configured = Boolean(host && user && pass);

  return {
    configured,
    host,
    port,
    secure,
    user,
    pass,
    fromName,
    fromEmail,
    rejectUnauthorized,
    siesaEmailCompras: (process.env.SIESA_EMAIL_COMPRAS || 'compras@contexsas.com').trim(),
    siesaEmailSistemas: (
      process.env.SIESA_EMAIL_SISTEMAS || 'soportesiesa@contexsas.com,sistemas@contexsas.com'
    ).trim(),
  };
}

export function getPublicSmtpStatus() {
  const cfg = getSmtpConfig();
  return {
    configured: cfg.configured,
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    user: cfg.user,
    fromEmail: cfg.fromEmail,
    siesaRecipients: {
      'COMPRAS-MILADYS YEE': cfg.siesaEmailCompras,
      SISTEMAS: cfg.siesaEmailSistemas,
    },
  };
}

export function parseRecipientList(raw?: string): string[] {
  if (!raw) return [];
  return raw
    .split(/[,;\s]+/)
    .map((e) => e.trim().toLowerCase())
    .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));
}

function escapeHtml(text?: string): string {
  return (text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDateDisplay(dateStr?: string): string {
  if (!dateStr) return '---';
  const m = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  return dateStr;
}

function createTransporter() {
  const cfg = getSmtpConfig();
  if (!cfg.configured) {
    throw new Error(
      'El servidor SMTP no está configurado. Verifica las variables SMTP_HOST, SMTP_USER y SMTP_PASS en .env.local.'
    );
  }
  return {
    cfg,
    transporter: nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      auth: {
        user: cfg.user,
        pass: cfg.pass,
      },
      tls: {
        rejectUnauthorized: cfg.rejectUnauthorized,
      },
      connectionTimeout: 12000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
    }),
  };
}

function buildInlineImageAttachment(
  dataUrl: string,
  cid: string,
  filenameBase: string
): Attachment | null {
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
  if (!match) return null;
  const contentType = match[1];
  const base64Data = match[2];
  const ext = contentType.includes('png') ? 'png' : 'jpg';
  return {
    filename: `${filenameBase}.${ext}`,
    content: Buffer.from(base64Data, 'base64'),
    contentType,
    cid,
  };
}

function wrapEmailLayout(title: string, badge: string, bodyHtml: string, hasLogo = true): string {
  const logoCell = hasLogo
    ? `<td valign="middle" style="padding-right:18px;width:110px;">
         <img src="cid:${LOGO_CID}" alt="CONTEX S.A.S." height="46" style="height:46px;width:auto;display:block;border:0;" />
       </td>`
    : '';
  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f1f5f9;font-family:Arial,Helvetica,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f1f5f9;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:620px;background-color:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e2e8f0;">
          <tr>
            <td style="background-color:#1e293b;padding:18px 24px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  ${logoCell}
                  <td valign="middle" style="${hasLogo ? 'border-left:1px solid #334155;padding-left:18px;' : ''}">
                    <div style="font-size:11px;letter-spacing:1.2px;text-transform:uppercase;color:#5eead4;font-weight:700;margin-bottom:4px;">
                      ${escapeHtml(badge)}
                    </div>
                    <div style="font-size:19px;font-weight:700;color:#ffffff;line-height:1.25;">
                      ${escapeHtml(title)}
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:24px 26px;">
              ${bodyHtml}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export async function sendAprobacionVentasEmail(payload: AprobacionVentasEmailPayload) {
  const recipients = parseRecipientList(payload.to);
  if (recipients.length === 0) {
    throw new Error('No hay un correo destinatario válido para el aprobador de Ventas.');
  }

  const { cfg, transporter } = createTransporter();
  const safeItems = Array.isArray(payload.items) ? payload.items : [];
  const attachments: Attachment[] = [];
  const logoAtt = getContexWhiteLogoAttachment();
  if (logoAtt) attachments.push(logoAtt);

  const rowsHtml = safeItems
    .map((item, idx) => {
      let photoHtml = '<span style="color:#94a3b8;font-size:12px;">Sin imagen</span>';
      if (item.imagenMuestra && item.imagenMuestra.startsWith('data:image/')) {
        const cid = `muestra-${idx + 1}@contexsas.com`;
        const att = buildInlineImageAttachment(item.imagenMuestra, cid, `muestra_${idx + 1}`);
        if (att) {
          attachments.push(att);
          photoHtml = `<img src="cid:${cid}" alt="Muestra ${idx + 1}" style="max-width:110px;max-height:72px;border-radius:6px;border:1px solid #cbd5e1;display:block;" />`;
        }
      }
      return `<tr>
        <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;font-weight:700;color:#0f172a;font-size:13px;">${escapeHtml(item.referencia)}</td>
        <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;color:#334155;font-size:13px;">${escapeHtml(item.medida || '—')}</td>
        <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;">${photoHtml}</td>
      </tr>`;
    })
    .join('');

  const resumenRef =
    safeItems.length <= 1
      ? safeItems[0]?.referencia || 'Marquilla'
      : `${safeItems[0]?.referencia || 'Marquillas'} (+${safeItems.length - 1} más)`;

  const subject = `[Aprobación Marquilla] ${payload.consecutivo} — ${resumenRef}`;

  const obsBlock = payload.observacion
    ? `<div style="margin:16px 0;padding:12px 14px;background-color:#f8fafc;border-left:4px solid #0f766e;border-radius:6px;font-size:13px;color:#334155;">
         <strong>Observación:</strong> ${escapeHtml(payload.observacion)}
       </div>`
    : '';

  const bodyHtml = `
    <p style="margin:0 0 12px;font-size:14px;color:#1e293b;">
      Hola <strong>${escapeHtml(payload.aprobadorNombre)}</strong>,
    </p>
    <p style="margin:0 0 16px;font-size:14px;color:#334155;line-height:1.5;">
      Tienes una nueva solicitud de aprobación de ${safeItems.length > 1 ? `<strong>${safeItems.length} marquillas</strong>` : 'marquilla'} lista para tu revisión en 1 clic.
    </p>

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;border:1px solid #e2e8f0;border-radius:8px;overflow:hidden;margin-bottom:18px;">
      <thead>
        <tr style="background-color:#f1f5f9;">
          <th align="left" style="padding:9px 12px;font-size:11px;text-transform:uppercase;color:#475569;border-bottom:1px solid #cbd5e1;">Referencia / Marquilla</th>
          <th align="left" style="padding:9px 12px;font-size:11px;text-transform:uppercase;color:#475569;border-bottom:1px solid #cbd5e1;">Medida</th>
          <th align="left" style="padding:9px 12px;font-size:11px;text-transform:uppercase;color:#475569;border-bottom:1px solid #cbd5e1;">Muestra</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
    </table>

    ${obsBlock}

    <div style="text-align:center;margin:24px 0 14px;">
      <a href="${escapeHtml(payload.approvalUrl)}" target="_blank" style="display:inline-block;background-color:#0f766e;color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;padding:13px 26px;border-radius:10px;">
        Revisar y Aprobar en 1 Clic
      </a>
    </div>
    <p style="margin:0;font-size:12px;color:#64748b;text-align:center;word-break:break-all;">
      Si el botón no abre, copia este enlace en tu navegador:<br />
      <a href="${escapeHtml(payload.approvalUrl)}" style="color:#0f766e;">${escapeHtml(payload.approvalUrl)}</a>
    </p>
  `;

  const plainItems = safeItems
    .map((it, i) => `${i + 1}. ${it.referencia}${it.medida ? ` (${it.medida})` : ''}`)
    .join('\n');

  const text = [
    `Hola ${payload.aprobadorNombre},`,
    '',
    `Tienes una nueva solicitud de aprobación de marquilla (${payload.consecutivo}).`,
    `Fecha: ${formatDateDisplay(payload.fecha)}`,
    '',
    'Marquillas:',
    plainItems,
    payload.observacion ? `\nObservación: ${payload.observacion}` : '',
    '',
    `Revisar y aprobar aquí: ${payload.approvalUrl}`,
  ].join('\n');

  const bcc =
    cfg.fromEmail && !recipients.includes(cfg.fromEmail.toLowerCase())
      ? cfg.fromEmail
      : undefined;

  const info = await transporter.sendMail({
    from: `"${cfg.fromName}" <${cfg.fromEmail}>`,
    to: recipients.join(', '),
    bcc,
    subject,
    text,
    html: wrapEmailLayout(
      `Aprobación de Marquillas — ${payload.consecutivo}`,
      'ÁREA DE MARQUILLAS',
      bodyHtml,
      Boolean(logoAtt)
    ),
    attachments,
  });

  return { messageId: info.messageId, sentTo: recipients.join(', ') };
}

export async function sendSolicitudSiesaEmail(payload: SolicitudSiesaEmailPayload) {
  const recipients = parseRecipientList(payload.to);
  if (recipients.length === 0) {
    throw new Error('No hay correos destinatarios válidos para la solicitud SIESA.');
  }

  const { cfg, transporter } = createTransporter();

  const rawItems: SolicitudSiesaEmailItem[] =
    Array.isArray(payload.items) && payload.items.length > 0
      ? payload.items
      : payload.marquillaSolicitada
        ? [
            {
              marquilla: payload.marquillaSolicitada,
              medida: payload.medida,
              descripcion: payload.descripcion || payload.observacion,
              sugerencia: payload.sugerenciaSiesa,
            },
          ]
        : [];

  const normalizedItems = rawItems
    .map((it) => {
      const marquilla = (it.marquilla || '').trim().toUpperCase();
      const medida = (it.medida || '').trim().toUpperCase() || 'SIN MEDIDAS';
      const descripcion = (it.descripcion || '').trim().toUpperCase() || '---';
      const defaultSug = marquilla ? `MARQ${marquilla.replace(/\s+/g, '')}` : '';
      const sugerencia = (it.sugerencia || '').trim().toUpperCase() || defaultSug;
      return { marquilla, medida, descripcion, sugerencia };
    })
    .filter((it) => it.marquilla.length > 0);

  if (normalizedItems.length === 0) {
    throw new Error('Debe incluir al menos una marquilla para solicitar creación en SIESA.');
  }

  const isMulti = normalizedItems.length > 1;
  const subject = 'CREACION DE REFERENCIA (MARQUILLAS) EN EL SISTEMA';

  const rowsHtml = normalizedItems
    .map((it, idx) => {
      const rowBg = idx % 2 === 0 ? '#ffffff' : '#f8fafc';
      const topBorder = idx === 0 ? '' : 'border-top:1px solid #e2e8f0;';
      return `<tr style="background-color:${rowBg};">
            <td align="center" style="padding:14px 12px;${topBorder}border-right:1px solid #e2e8f0;font-size:14px;font-weight:800;color:#0f172a;">${escapeHtml(it.marquilla)}</td>
            <td align="center" style="padding:14px 12px;${topBorder}border-right:1px solid #e2e8f0;font-size:13px;color:#475569;">${escapeHtml(it.medida)}</td>
            <td align="center" style="padding:14px 12px;${topBorder}border-right:1px solid #e2e8f0;font-size:13px;font-weight:600;color:#334155;">${escapeHtml(it.descripcion)}</td>
            <td align="center" style="padding:14px 12px;${topBorder}">
              <span style="display:inline-block;background-color:#f0fdfa;color:#0f766e;border:1px solid #99f6e4;border-radius:6px;padding:5px 10px;font-family:Consolas,'Courier New',monospace;font-size:13px;font-weight:800;letter-spacing:0.3px;">${escapeHtml(it.sugerencia)}</span>
            </td>
          </tr>`;
    })
    .join('');

  const bodyHtml = `
    <p style="margin:0 0 12px;font-size:14px;color:#1e293b;">
      Buen día,
    </p>
    <p style="margin:0 0 18px;font-size:14px;color:#334155;line-height:1.5;">
      Por favor colaborar con la <strong>creación de ${isMulti ? 'códigos' : 'código'} en SIESA</strong> para ${isMulti ? `las siguientes <strong>${normalizedItems.length} marquillas</strong>` : 'la siguiente marquilla'}:
    </p>

    <div style="border-radius:10px;overflow:hidden;border:1px solid #cbd5e1;">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;width:100%;">
        <thead>
          <tr style="background-color:#0f766e;">
            <th align="center" style="padding:11px 12px;font-size:11px;font-weight:700;color:#ffffff;text-transform:uppercase;letter-spacing:0.8px;border-right:1px solid #14867d;">MARQUILLA</th>
            <th align="center" style="padding:11px 12px;font-size:11px;font-weight:700;color:#ffffff;text-transform:uppercase;letter-spacing:0.8px;border-right:1px solid #14867d;">MEDIDAS</th>
            <th align="center" style="padding:11px 12px;font-size:11px;font-weight:700;color:#ffffff;text-transform:uppercase;letter-spacing:0.8px;border-right:1px solid #14867d;">DESCRIPCIÓN</th>
            <th align="center" style="padding:11px 12px;font-size:11px;font-weight:700;color:#ffffff;text-transform:uppercase;letter-spacing:0.8px;">SUGERENCIA</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>
    </div>
  `;

  const plainLines = normalizedItems.map(
    (it, i) =>
      `${i + 1}. MARQUILLA: ${it.marquilla} | MEDIDAS: ${it.medida} | DESCRIPCIÓN: ${it.descripcion} | SUGERENCIA: ${it.sugerencia}`
  );

  const text = [
    'Buen día,',
    '',
    `Por favor colaborar con la creación de ${isMulti ? 'códigos' : 'código'} en SIESA:`,
    '',
    ...plainLines,
  ].join('\n');

  const logoAtt = getContexWhiteLogoAttachment();
  const attachments: Attachment[] = logoAtt ? [logoAtt] : [];
  const bcc =
    cfg.fromEmail && !recipients.includes(cfg.fromEmail.toLowerCase())
      ? cfg.fromEmail
      : undefined;

  const info = await transporter.sendMail({
    from: `"${cfg.fromName}" <${cfg.fromEmail}>`,
    to: recipients.join(', '),
    bcc,
    subject,
    text,
    html: wrapEmailLayout(
      isMulti
        ? `Solicitud de Creación en SIESA (${normalizedItems.length} marquillas)`
        : 'Solicitud de Creación de Marquilla en SIESA',
      'CREACIÓN EN SIESA',
      bodyHtml,
      Boolean(logoAtt)
    ),
    attachments,
  });

  return { messageId: info.messageId, sentTo: recipients.join(', ') };
}

export async function verifySmtpConnection(testRecipient?: string) {
  const { cfg, transporter } = createTransporter();
  await transporter.verify();
  if (testRecipient) {
    const recipients = parseRecipientList(testRecipient);
    if (recipients.length > 0) {
      const logoAtt = getContexWhiteLogoAttachment();
      const info = await transporter.sendMail({
        from: `"${cfg.fromName}" <${cfg.fromEmail}>`,
        to: recipients.join(', '),
        subject: '[Prueba SMTP] Motor de Correos — Control de Marquillas CONTEX S.A.S.',
        text: 'Conexión SMTP verificada correctamente desde el módulo de Marquillas.',
        html: wrapEmailLayout(
          'Conexión SMTP Verificada',
          'PRUEBA DEL SISTEMA',
          `<p style="margin:0;font-size:14px;color:#1e293b;">El motor de envío automático de correos está funcionando correctamente usando <strong>${escapeHtml(cfg.host)}:${cfg.port}</strong> (${escapeHtml(cfg.user)}).</p>`,
          Boolean(logoAtt)
        ),
        attachments: logoAtt ? [logoAtt] : [],
      });
      return { verified: true, messageId: info.messageId, sentTo: recipients.join(', ') };
    }
  }
  return { verified: true };
}

