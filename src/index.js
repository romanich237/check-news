import { Bot, GrammyError, HttpError } from 'grammy';
import { config } from './config.js';
import { checkText } from './services/fact-checker.js';
import { formatReport } from './utils/report.js';

const bot = new Bot(config.botToken);

bot.use(async (ctx, next) => {
  if (config.allowedUserIds.size && !config.allowedUserIds.has(ctx.from?.id)) {
    await ctx.reply('Доступ к боту ограничен.');
    return;
  }
  await next();
});

bot.command('start', (ctx) => ctx.reply(
  '<b>Проверь новость</b>\n\nПерешлите публикацию или отправьте текст, ссылку либо фотографию. Я постараюсь найти первоисточник, проверить основные утверждения и покажу, каких данных не хватает.\n\nБот не заменяет журналиста и не выдаёт предположение за установленный факт.',
  { parse_mode: 'HTML' }
));

bot.command('help', (ctx) => ctx.reply(
  '<b>Что можно отправить</b>\n• текст или пересланный пост;\n• ссылку на публикацию;\n• фотографию или скриншот с подписью.\n\nНаиболее точный результат получается, когда в сообщении есть полный текст и ссылка.',
  { parse_mode: 'HTML' }
));

bot.on(['message:text', 'message:photo'], async (ctx) => {
  const text = ctx.message.text || ctx.message.caption || '';
  if (!text && !ctx.message.photo) {
    await ctx.reply('Добавьте подпись или поясните, какую информацию нужно проверить.');
    return;
  }

  const waiting = await ctx.reply('🔎 Проверяю утверждения и ищу источники…');
  try {
    let imageUrl;
    if (ctx.message.photo) {
      const photo = ctx.message.photo.at(-1);
      if (photo.file_size > config.maxFileSizeBytes) throw new Error('Файл слишком большой');
      const file = await ctx.api.getFile(photo.file_id);
      const response = await fetch(`https://api.telegram.org/file/bot${config.botToken}/${file.file_path}`, {
        signal: AbortSignal.timeout(15_000)
      });
      if (!response.ok) throw new Error('Не удалось скачать изображение');
      const mimeType = response.headers.get('content-type') || 'image/jpeg';
      const buffer = Buffer.from(await response.arrayBuffer());
      imageUrl = `data:${mimeType};base64,${buffer.toString('base64')}`;
    }

    const report = await checkText(text, imageUrl);
    await ctx.api.editMessageText(ctx.chat.id, waiting.message_id, formatReport(report), {
      parse_mode: 'HTML',
      link_preview_options: { is_disabled: true }
    });
  } catch (error) {
    console.error(error);
    await ctx.api.editMessageText(ctx.chat.id, waiting.message_id, 'Не удалось завершить проверку. Попробуйте ещё раз или отправьте материал вместе со ссылкой на источник.');
  }
});

bot.on('message', (ctx) => ctx.reply('Пока я принимаю текст, ссылки и фотографии. Поддержка видео появится в следующей версии.'));

bot.catch((error) => {
  const cause = error.error;
  if (cause instanceof GrammyError) console.error('Telegram API:', cause.description);
  else if (cause instanceof HttpError) console.error('Telegram network:', cause);
  else console.error('Unknown error:', cause);
});

bot.start({
  onStart: ({ username }) => console.log(`@${username} запущен`),
  drop_pending_updates: false
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => bot.stop());
}
