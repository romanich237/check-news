import { escapeHtml, truncate } from './text.js';

const verdicts = {
  confirmed: '✅ Подтверждено',
  mostly_true: '🟢 В основном правда',
  uncertain: '🟡 Недостаточно данных',
  mostly_false: '🟠 В основном неправда',
  false: '🔴 Не соответствует фактам',
  opinion: '💬 Мнение или оценка'
};

const statuses = {
  confirmed: '✅',
  disputed: '❌',
  unverified: '❔',
  opinion: '💬'
};

export function formatReport(report) {
  const lines = [
    `<b>${verdicts[report.verdict] || '🟡 Результат проверки'}</b>`,
    `Уверенность анализа: <b>${report.confidence}%</b>`,
    '',
    escapeHtml(report.summary)
  ];

  if (report.origin?.publisher || report.origin?.url) {
    lines.push('', '<b>Первоисточник</b>');
    if (report.origin.publisher) lines.push(`Автор/издание: ${escapeHtml(report.origin.publisher)}`);
    if (report.origin.published_at) lines.push(`Дата: ${escapeHtml(report.origin.published_at)}`);
    if (report.origin.url) lines.push(`<a href="${escapeHtml(report.origin.url)}">Открыть источник</a>`);
    if (report.origin.note) lines.push(escapeHtml(report.origin.note));
  }

  if (report.claims?.length) {
    lines.push('', '<b>Проверенные утверждения</b>');
    for (const item of report.claims.slice(0, 6)) {
      lines.push(`${statuses[item.status] || '•'} <b>${escapeHtml(truncate(item.claim, 300))}</b>`);
      lines.push(escapeHtml(truncate(item.explanation, 500)));
      for (const url of (item.source_urls || []).slice(0, 2)) {
        lines.push(`<a href="${escapeHtml(url)}">Источник</a>`);
      }
    }
  }

  if (report.manipulation?.length) {
    lines.push('', '<b>Признаки манипуляции</b>');
    lines.push(...report.manipulation.slice(0, 5).map((item) => `• ${escapeHtml(item)}`));
  }

  if (report.limitations?.length) {
    lines.push('', '<b>Не удалось проверить</b>');
    lines.push(...report.limitations.slice(0, 5).map((item) => `• ${escapeHtml(item)}`));
  }

  lines.push('', '<i>Результат является автоматическим анализом, а не гарантией достоверности.</i>');
  return truncate(lines.join('\n'), 4000);
}
