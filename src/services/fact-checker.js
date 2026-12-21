import OpenAI from 'openai';
import pLimit from 'p-limit';
import { config } from '../config.js';
import { extractUrls, truncate } from '../utils/text.js';
import { readPage } from './page-reader.js';
import { searchWeb } from './search.js';

const ai = new OpenAI({ apiKey: config.aiApiKey, baseURL: config.aiBaseUrl });
const limit = pLimit(3);

function parseJson(content) {
  const cleaned = content.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  return JSON.parse(cleaned);
}

async function createStructuredCompletion(messages) {
  const baseRequest = {
    model: config.aiModel,
    temperature: 0.1,
    messages
  };

  try {
    return await ai.chat.completions.create({
      ...baseRequest,
      response_format: { type: 'json_schema', json_schema: jsonSchema }
    });
  } catch (error) {
    console.warn('Провайдер не принял JSON Schema, используется совместимый режим:', error.message);
    return ai.chat.completions.create({
      ...baseRequest,
      response_format: { type: 'json_object' }
    });
  }
}

const jsonSchema = {
  name: 'fact_check',
  strict: true,
  schema: {
    type: 'object',
    additionalProperties: false,
    required: ['verdict', 'confidence', 'summary', 'origin', 'claims', 'manipulation', 'limitations'],
    properties: {
      verdict: { type: 'string', enum: ['confirmed', 'mostly_true', 'uncertain', 'mostly_false', 'false', 'opinion'] },
      confidence: { type: 'integer', minimum: 0, maximum: 100 },
      summary: { type: 'string' },
      origin: {
        type: 'object',
        additionalProperties: false,
        required: ['publisher', 'published_at', 'url', 'note'],
        properties: {
          publisher: { type: ['string', 'null'] },
          published_at: { type: ['string', 'null'] },
          url: { type: ['string', 'null'] },
          note: { type: 'string' }
        }
      },
      claims: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['claim', 'status', 'explanation', 'source_urls'],
          properties: {
            claim: { type: 'string' },
            status: { type: 'string', enum: ['confirmed', 'disputed', 'unverified', 'opinion'] },
            explanation: { type: 'string' },
            source_urls: { type: 'array', items: { type: 'string' } }
          }
        }
      },
      manipulation: { type: 'array', items: { type: 'string' } },
      limitations: { type: 'array', items: { type: 'string' } }
    }
  }
};

async function prepareEvidence(text) {
  const urls = extractUrls(text);
  const pages = await Promise.all(
    urls.map((url) => limit(() => readPage(url).catch((error) => ({ requestedUrl: url, error: error.message }))))
  );

  const queryResponse = await ai.chat.completions.create({
    model: config.aiModel,
    temperature: 0,
    messages: [
      { role: 'system', content: 'Сформулируй один короткий поисковый запрос для проверки главного фактического утверждения. Верни только запрос.' },
      { role: 'user', content: truncate(`${text}\n\n${JSON.stringify(pages)}`, 14_000) }
    ]
  });
  const query = truncate(queryResponse.choices[0]?.message?.content?.trim(), 300);
  const results = query ? await searchWeb(query, config.tavilyApiKey).catch(() => []) : [];
  return { pages, query, results };
}

export async function checkText(text, imageUrl) {
  const evidence = await prepareEvidence(text || 'Проверь содержание изображения');
  const content = [
    {
      type: 'text',
      text: [
        'Проверь материал. Не считай поисковую выдачу доказательством сама по себе.',
        'Не выдумывай источник, дату или подтверждение. Если данных недостаточно, прямо укажи это.',
        'Отделяй проверяемые факты от оценок, прогнозов, сатиры и эмоциональных формулировок.',
        `Материал:\n${truncate(text || '', 15_000)}`,
        `Доступные данные и результаты поиска:\n${truncate(JSON.stringify(evidence), 18_000)}`
      ].join('\n\n')
    }
  ];
  if (imageUrl) content.push({ type: 'image_url', image_url: { url: imageUrl, detail: 'high' } });

  const response = await createStructuredCompletion([
      { role: 'system', content: 'Ты аккуратный фактчекер. Твоя задача — показать пользователю основания вывода и границы проверки, а не вынести категоричный вердикт без доказательств.' },
      { role: 'user', content }
    ]);

  return parseJson(response.choices[0].message.content);
}
