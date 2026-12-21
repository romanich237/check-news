import * as cheerio from 'cheerio';
import { truncate } from '../utils/text.js';

const PRIVATE_HOSTS = /^(localhost|127\.|0\.0\.0\.0|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|\[?::1\]?$)/i;

export async function readPage(url) {
  const parsed = new URL(url);
  if (!['http:', 'https:'].includes(parsed.protocol) || PRIVATE_HOSTS.test(parsed.hostname)) {
    throw new Error('Недопустимый адрес');
  }

  const response = await fetch(parsed, {
    redirect: 'follow',
    signal: AbortSignal.timeout(10_000),
    headers: {
      'user-agent': 'CheckNewsBot/0.1 (+https://github.com/romanich237/check-news)',
      accept: 'text/html,application/xhtml+xml'
    }
  });

  if (!response.ok) throw new Error(`Сайт вернул ${response.status}`);
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('text/html')) throw new Error('Ссылка ведёт не на веб-страницу');

  const html = await response.text();
  const $ = cheerio.load(html.slice(0, 2_000_000));
  $('script, style, nav, footer, form, noscript').remove();

  return {
    requestedUrl: url,
    finalUrl: response.url,
    title: $('meta[property="og:title"]').attr('content') || $('title').first().text().trim(),
    publishedAt:
      $('meta[property="article:published_time"]').attr('content') ||
      $('time[datetime]').first().attr('datetime') ||
      null,
    author:
      $('meta[name="author"]').attr('content') ||
      $('[rel="author"]').first().text().trim() ||
      null,
    text: truncate($('article').text().replace(/\s+/g, ' ').trim() || $('body').text().replace(/\s+/g, ' ').trim(), 12_000)
  };
}
