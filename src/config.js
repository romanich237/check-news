import 'dotenv/config';
import { z } from 'zod';

const schema = z.object({
  BOT_TOKEN: z.string().min(1),
  OPENAI_API_KEY: z.string().min(1),
  OPENAI_MODEL: z.string().default('gpt-4.1-mini'),
  OPENAI_BASE_URL: z.string().url().default('https://api.openai.com/v1'),
  TAVILY_API_KEY: z.string().optional(),
  ALLOWED_USER_IDS: z.string().optional(),
  MAX_FILE_SIZE_MB: z.coerce.number().int().positive().max(50).default(15)
});

const env = schema.parse(process.env);

export const config = {
  botToken: env.BOT_TOKEN,
  openaiApiKey: env.OPENAI_API_KEY,
  openaiModel: env.OPENAI_MODEL,
  openaiBaseUrl: env.OPENAI_BASE_URL,
  tavilyApiKey: env.TAVILY_API_KEY,
  allowedUserIds: new Set(
    (env.ALLOWED_USER_IDS || '')
      .split(',')
      .map((value) => Number(value.trim()))
      .filter(Number.isSafeInteger)
  ),
  maxFileSizeBytes: env.MAX_FILE_SIZE_MB * 1024 * 1024
};
