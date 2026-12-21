import 'dotenv/config';
import { z } from 'zod';

const schema = z.object({
  BOT_TOKEN: z.string().min(1),
  AI_API_KEY: z.string().min(1).optional(),
  AI_MODEL: z.string().min(1).optional(),
  AI_BASE_URL: z.string().url().optional(),
  OPENAI_API_KEY: z.string().min(1).optional(),
  OPENAI_MODEL: z.string().min(1).optional(),
  OPENAI_BASE_URL: z.string().url().optional(),
  TAVILY_API_KEY: z.string().optional(),
  ALLOWED_USER_IDS: z.string().optional(),
  MAX_FILE_SIZE_MB: z.coerce.number().int().positive().max(50).default(15)
});

const env = schema.parse(process.env);

const aiApiKey = env.AI_API_KEY || env.OPENAI_API_KEY;
if (!aiApiKey) throw new Error('Укажите AI_API_KEY в файле .env');

export const config = {
  botToken: env.BOT_TOKEN,
  aiApiKey,
  aiModel: env.AI_MODEL || env.OPENAI_MODEL || 'gpt-4.1-mini',
  aiBaseUrl: env.AI_BASE_URL || env.OPENAI_BASE_URL || 'https://api.openai.com/v1',
  tavilyApiKey: env.TAVILY_API_KEY,
  allowedUserIds: new Set(
    (env.ALLOWED_USER_IDS || '')
      .split(',')
      .map((value) => Number(value.trim()))
      .filter(Number.isSafeInteger)
  ),
  maxFileSizeBytes: env.MAX_FILE_SIZE_MB * 1024 * 1024
};
