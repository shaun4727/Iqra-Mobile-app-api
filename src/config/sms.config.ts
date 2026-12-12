export interface BulkSmsConfig {
  sandbox: boolean;
  apiUrl: string;
  apiKey: string;
  senderId: string;
}

export function getBulkSmsConfig(): BulkSmsConfig {
  const apiUrl = (process.env.BULKSMSBD_API_URL ?? 'https://bulksmsbd.net/api/smsapi').trim();
  const apiKey = (process.env.BULKSMSBD_API_KEY ?? '').trim();
  const senderId = (process.env.BULKSMSBD_SENDER_ID ?? '').trim();

  // BULKSMSBD_SANDBOX স্পষ্টভাবে 'false' না হলে বা apiKey না থাকলে নিরাপদভাবে sandbox মোডে থাকবে
  const sandboxEnv = (process.env.BULKSMSBD_SANDBOX ?? 'true').trim().toLowerCase();
  const sandbox = sandboxEnv !== 'false' || !apiKey;

  return {
    sandbox,
    apiUrl,
    apiKey,
    senderId,
  };
}