import cron from 'node-cron';
import { generateMonthlyDuesForMonth } from '../modules/fees/monthly-dues.service.js';

export function startMonthlyDuesCron() {
  // প্রতি মাসের ১ তারিখ রাত 00:01 (Asia/Dhaka) সময়ে চলবে
  cron.schedule(
    '1 0 1 * *',
    async () => {
      try {
        const result = await generateMonthlyDuesForMonth();
        console.log('[CRON] Monthly dues generation completed:', result);
      } catch (err) {
        console.error('[CRON] Monthly dues generation failed:', err);
      }
    },
    {
      timezone: 'Asia/Dhaka',
    },
  );
}