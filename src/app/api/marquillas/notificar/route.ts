import { NextRequest, NextResponse } from 'next/server';
import {
  getPublicSmtpStatus,
  sendAprobacionVentasEmail,
  sendSolicitudSiesaEmail,
  verifySmtpConnection,
} from '@/lib/mailer';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json({
    ok: true,
    smtp: getPublicSmtpStatus(),
  });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const tipo = String(body?.tipo || '');

    if (tipo === 'aprobacion_ventas') {
      const p = body?.payload || {};
      const result = await sendAprobacionVentasEmail({
        to: String(p.to || ''),
        aprobadorNombre: String(p.aprobadorNombre || 'Ventas'),
        consecutivo: String(p.consecutivo || ''),
        fecha: String(p.fecha || ''),
        items: Array.isArray(p.items) ? p.items : [],
        observacion: p.observacion ? String(p.observacion) : '',
        creadoPor: p.creadoPor ? String(p.creadoPor) : '',
        approvalUrl: String(p.approvalUrl || ''),
      });
      return NextResponse.json({ ok: true, ...result });
    }

    if (tipo === 'solicitud_siesa') {
      const p = body?.payload || {};
      const result = await sendSolicitudSiesaEmail({
        to: String(p.to || ''),
        responsable: String(p.responsable || 'Responsable SIESA'),
        fechaSolicitud: String(p.fechaSolicitud || ''),
        marquillaSolicitada: p.marquillaSolicitada ? String(p.marquillaSolicitada) : '',
        medida: p.medida ? String(p.medida) : '',
        descripcion: p.descripcion ? String(p.descripcion) : '',
        sugerenciaSiesa: p.sugerenciaSiesa ? String(p.sugerenciaSiesa) : '',
        observacion: p.observacion ? String(p.observacion) : '',
        items: Array.isArray(p.items) ? p.items : undefined,
        creadoPor: p.creadoPor ? String(p.creadoPor) : '',
      });
      return NextResponse.json({ ok: true, ...result });
    }

    if (tipo === 'test_smtp') {
      const result = await verifySmtpConnection(
        body?.testRecipient ? String(body.testRecipient) : undefined
      );
      return NextResponse.json({ ok: true, ...result });
    }

    return NextResponse.json(
      { ok: false, error: `Tipo de notificación no reconocido: "${tipo}".` },
      { status: 400 }
    );
  } catch (err: any) {
    console.error('[API /api/marquillas/notificar] Error:', err);
    return NextResponse.json(
      {
        ok: false,
        error: err?.message || 'Error inesperado enviando el correo.',
      },
      { status: 500 }
    );
  }
}

