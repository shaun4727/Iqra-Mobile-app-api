import { prisma } from '../lib/prisma.js';
import { getBulkSmsConfig, type BulkSmsConfig } from '../config/sms.config.js';
import {
  SmsCategory,
  SmsLanguage,
  SmsRecipientType,
  SmsStatus,
} from '../generated/prisma/enums.js';

export interface SendSmsParams {
  recipientPhone: string;
  message: string;
  recipientType?: SmsRecipientType;
  category?: SmsCategory;
  sentById?: string | null;
}

function normalizeBdPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('880')) return digits;
  if (digits.startsWith('01')) return `88${digits}`;
  return digits;
}

function detectSmsLanguage(message: string): SmsLanguage {
  return /[\u0980-\u09FF]/.test(message) ? SmsLanguage.BN : SmsLanguage.EN;
}

async function dispatchToBulkSmsBd(
  config: BulkSmsConfig,
  phone: string,
  message: string,
): Promise<{ status: SmsStatus; gatewayResponse: string }> {
  if (config.sandbox) {
    return {
      status: SmsStatus.SENT,
      gatewayResponse: `[SANDBOX] Dry-run only; no live SMS sent to ${phone}`,
    };
  }

  try {
    const formBody = new URLSearchParams();
    formBody.set('api_key', config.apiKey);
    formBody.set('type', 'text');
    formBody.set('number', phone);
    if (config.senderId) {
      formBody.set('senderid', config.senderId);
    }
    formBody.set('message', message);

    const response = await fetch(config.apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: formBody.toString(),
    });

    const rawText = await response.text();
    const trimmedResponse = rawText.slice(0, 500);

    let responseCode: number | null = null;
    try {
      const parsed = JSON.parse(rawText) as { response_code?: number | string };
      if (parsed.response_code !== undefined) {
        responseCode = Number(parsed.response_code);
      }
    } catch {
      // নন-JSON রেসপন্স হলে নিচের HTTP স্ট্যাটাস চেক প্রযোজ্য হবে
    }

    const isSuccess = response.ok && (responseCode === null || responseCode === 202);

    return {
      status: isSuccess ? SmsStatus.SENT : SmsStatus.FAILED,
      gatewayResponse: trimmedResponse || `HTTP ${response.status}`,
    };
  } catch (err) {
    return {
      status: SmsStatus.FAILED,
      gatewayResponse: err instanceof Error ? err.message : 'Network error while sending SMS',
    };
  }
}

export async function sendBulkSms(params: SendSmsParams) {
  const config = getBulkSmsConfig();
  const normalizedPhone = normalizeBdPhone(params.recipientPhone);

  const { status, gatewayResponse } = await dispatchToBulkSmsBd(
    config,
    normalizedPhone,
    params.message,
  );

  const log = await prisma.smsLog.create({
    data: {
      recipientPhone: normalizedPhone,
      recipientType: params.recipientType ?? SmsRecipientType.GUARDIAN,
      category: params.category ?? SmsCategory.ATTENDANCE,
      language: detectSmsLanguage(params.message),
      messageBody: params.message,
      gatewayResponse,
      status,
      sentById: params.sentById ?? null,
    },
  });

  return {
    log,
    sent: status === SmsStatus.SENT,
    status,
    sandbox: config.sandbox,
  };
}