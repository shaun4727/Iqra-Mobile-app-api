import { createApp } from './app.js';
import { env } from './config/env.js';
import { startMonthlyDuesCron } from './jobs/monthly-dues.cron.js';


const app = createApp();

const server = app.listen(env.PORT, () => {
  // ... app.listen(...) এর ভেতরে:
  startMonthlyDuesCron();
  console.log(`🚀 iqra-school-api running on http://localhost:${env.PORT} (${env.NODE_ENV})`);
});


function shutdown(signal: string) {
  console.log(`\nReceived ${signal}. Closing HTTP server...`);
  server.close(() => {
    console.log('HTTP server closed cleanly.');
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));