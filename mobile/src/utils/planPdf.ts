import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { formatMoney } from '@/utils/format';
import { TreatmentPlanDetail } from '@/types';

export async function shareTreatmentPlanPdf(plan: TreatmentPlanDetail, clinicName?: string) {
  const currency = plan.currency || 'TRY';
  const rows = (plan.items || [])
    .map(
      (item, idx) => `
      <tr>
        <td style="padding:8px;border-bottom:1px solid #e2e8f0;">${idx + 1}</td>
        <td style="padding:8px;border-bottom:1px solid #e2e8f0;">${item.toothNo || '-'}</td>
        <td style="padding:8px;border-bottom:1px solid #e2e8f0;">${item.treatment}</td>
        <td style="padding:8px;border-bottom:1px solid #e2e8f0;text-align:center;">${item.quantity}</td>
        <td style="padding:8px;border-bottom:1px solid #e2e8f0;text-align:right;">${formatMoney(Number(item.price) * item.quantity, currency)}</td>
      </tr>`
    )
    .join('');

  const total = Math.max(0, Number(plan.totalPrice || 0) - Number(plan.discount || 0));
  const patientName = plan.patient ? `${plan.patient.name} ${plan.patient.surname}` : '-';

  const html = `
  <!doctype html>
  <html>
    <head>
      <meta charset="utf-8" />
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, sans-serif; color: #0f172a; padding: 28px; }
        h1 { margin: 0 0 4px 0; font-size: 22px; }
        .muted { color: #64748b; font-size: 13px; }
        table { width: 100%; border-collapse: collapse; margin-top: 20px; font-size: 13px; }
        th { background: #f1f5f9; padding: 8px; text-align: left; border-bottom: 2px solid #cbd5e1; }
        .summary { margin-top: 20px; text-align: right; font-size: 14px; }
        .grand { font-size: 18px; font-weight: 700; margin-top: 6px; }
        .note { margin-top: 20px; padding: 12px; background: #f8fafc; border-radius: 8px; font-size: 13px; }
      </style>
    </head>
    <body>
      <h1>${clinicName || 'Okliva Diş Kliniği'}</h1>
      <div class="muted">Hizmet / Teklif Özeti · Müşteri: <strong>${patientName}</strong>${plan.doctor?.name ? ` · Sorumlu: ${plan.doctor.name}` : ''}</div>
      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>Diş</th>
            <th>İşlem</th>
            <th style="text-align:center;">Adet</th>
            <th style="text-align:right;">Tutar</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
      <div class="summary">
        <div>Ara Toplam: ${formatMoney(plan.totalPrice, currency)}</div>
        ${Number(plan.discount || 0) > 0 ? `<div>İskonto: -${formatMoney(plan.discount, currency)}</div>` : ''}
        <div class="grand">Genel Toplam: ${formatMoney(total, currency)}</div>
      </div>
      ${plan.paymentPlan?.note ? `<div class="note"><strong>Ödeme Planı:</strong> ${plan.paymentPlan.note}</div>` : ''}
      ${plan.notes ? `<div class="note"><strong>Notlar:</strong> ${plan.notes}</div>` : ''}
    </body>
  </html>`;

  const { uri } = await Print.printToFileAsync({ html });
  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(uri, {
      mimeType: 'application/pdf',
      dialogTitle: 'Tedavi Planı PDF',
    });
  }
}
