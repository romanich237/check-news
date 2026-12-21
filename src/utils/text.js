export function escapeHtml(value = '') {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

export function extractUrls(text = '') {
  return [...new Set(text.match(/https?:\/\/[^\s<>]+/gi) || [])]
    .map((url) => url.replace(/[),.!?]+$/, ''))
    .slice(0, 5);
}

export function truncate(text, length) {
  if (!text || text.length <= length) return text;
  return `${text.slice(0, length - 1)}…`;
}
