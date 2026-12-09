import 'dotenv/config';
import { signalPostBot } from './src/server/telegramBot.ts';
import { parseCollectorEnv, sanitizeEnvSecret } from './src/lib/otpCollector.ts';

/**
 * Standalone Headless SignalPost AI Bot Daemon (`npm run bot`).
 * Runs 24/7 with zero web UI or browser required — listens to 2-way Telegram commands
 * and proactively pushes scheduled email digests from your read-only mailbox.
 */
async function main() {
  const token = sanitizeEnvSecret(process.env.TELEGRAM_BOT_TOKEN);
  const chatId = sanitizeEnvSecret(process.env.TELEGRAM_CHAT_ID);
  const mailbox = parseCollectorEnv(process.env);

  console.log('======================================================');
  console.log('  SignalPost Autonomous AI Bot (Headless Daemon)');
  console.log('======================================================');

  if (!token) {
    console.error('Missing TELEGRAM_BOT_TOKEN in .env or environment secrets.');
    console.error('1. Open Telegram and message @BotFather -> /newbot');
    console.error('2. Set TELEGRAM_BOT_TOKEN=<your_token> in .env');
    console.error('3. Re-run: npm run bot');
    process.exit(1);
  }

  if (!mailbox.configured) {
    console.warn(
      '[Warning] COLLECTOR_EMAIL / COLLECTOR_APP_PASSWORD not set. Slash commands that scan live email will require mailbox credentials.'
    );
  }

  if (!chatId) {
    console.log(
      '[Setup Tip] TELEGRAM_CHAT_ID is not set yet. Send /start to your bot in Telegram — it will reply with your numeric Chat ID.'
    );
  }

  await signalPostBot.start();

  const shutdown = (signal: string) => {
    console.log(`\n[SignalPost Bot] Received ${signal}. Shutting down cleanly...`);
    signalPostBot.stop();
    process.exit(0);
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((err) => {
  console.error('[SignalPost Bot] Fatal error:', err);
  process.exit(1);
});
