export type SettingCategory =
  | 'BRAND'
  | 'TAX'
  | 'PAYMENT'
  | 'WHATSAPP'
  | 'EMAIL'
  | 'BACKUP'
  | 'SECURITY'
  | 'GENERAL';

export interface SettingDefinition {
  category: SettingCategory;
  isPublic: boolean;
  isEncrypted: boolean;
  superAdminOnly: boolean;
  description: string;
}

export const SETTING_DEFINITIONS: Record<string, SettingDefinition> = {
  // 1. Corporate Identity & Branding
  COMPANY_NAME: { category: 'BRAND', isPublic: true, isEncrypted: false, superAdminOnly: false, description: 'Registered company name' },
  COMPANY_TAGLINE: { category: 'BRAND', isPublic: true, isEncrypted: false, superAdminOnly: false, description: 'Company tagline' },
  COMPANY_WEBSITE: { category: 'BRAND', isPublic: true, isEncrypted: false, superAdminOnly: false, description: 'Official company website URL' },
  CRM_PORTAL_URL: { category: 'BRAND', isPublic: true, isEncrypted: false, superAdminOnly: false, description: 'CRM application base URL' },
  COMPANY_ADDRESS: { category: 'BRAND', isPublic: true, isEncrypted: false, superAdminOnly: false, description: 'Registered company address' },
  COMPANY_EMAIL: { category: 'BRAND', isPublic: true, isEncrypted: false, superAdminOnly: false, description: 'Official contact email' },
  COMPANY_PHONE: { category: 'BRAND', isPublic: true, isEncrypted: false, superAdminOnly: false, description: 'Official contact phone' },
  AUTHORIZED_PERSON_NAME: { category: 'BRAND', isPublic: true, isEncrypted: false, superAdminOnly: false, description: 'Authorized signatory name' },
  COMPANY_LOGO_PATH: { category: 'BRAND', isPublic: true, isEncrypted: false, superAdminOnly: false, description: 'Uploaded company logo filename' },
  COMPANY_SIGNATURE_PATH: { category: 'BRAND', isPublic: false, isEncrypted: false, superAdminOnly: false, description: 'Uploaded digital signature filename' },
  COMPANY_STAMP_PATH: { category: 'BRAND', isPublic: false, isEncrypted: false, superAdminOnly: false, description: 'Uploaded company stamp filename' },

  // 2. GST & Banking Configuration
  COMPANY_GSTIN: { category: 'TAX', isPublic: true, isEncrypted: false, superAdminOnly: false, description: '15-character GSTIN' },
  COMPANY_PAN: { category: 'TAX', isPublic: true, isEncrypted: false, superAdminOnly: false, description: '10-character PAN' },
  DEFAULT_GST_RATE: { category: 'TAX', isPublic: true, isEncrypted: false, superAdminOnly: false, description: 'Default GST percentage' },
  CGST_RATE: { category: 'TAX', isPublic: true, isEncrypted: false, superAdminOnly: false, description: 'Default CGST percentage' },
  SGST_RATE: { category: 'TAX', isPublic: true, isEncrypted: false, superAdminOnly: false, description: 'Default SGST percentage' },
  IGST_RATE: { category: 'TAX', isPublic: true, isEncrypted: false, superAdminOnly: false, description: 'Default IGST percentage' },
  TAX_AUTO_SPLIT: { category: 'TAX', isPublic: true, isEncrypted: false, superAdminOnly: false, description: 'Auto-split CGST/SGST from default GST rate' },
  BANK_NAME: { category: 'PAYMENT', isPublic: true, isEncrypted: false, superAdminOnly: false, description: 'Settlement bank name' },
  BANK_ACCOUNT_NUMBER: { category: 'PAYMENT', isPublic: false, isEncrypted: false, superAdminOnly: false, description: 'Settlement bank account number' },
  BANK_IFSC: { category: 'PAYMENT', isPublic: true, isEncrypted: false, superAdminOnly: false, description: 'Bank IFSC code' },
  BANK_ACCOUNT_NAME: { category: 'PAYMENT', isPublic: true, isEncrypted: false, superAdminOnly: false, description: 'Account holder name' },
  BANK_BRANCH: { category: 'PAYMENT', isPublic: true, isEncrypted: false, superAdminOnly: false, description: 'Bank branch name' },
  UPI_ID: { category: 'PAYMENT', isPublic: true, isEncrypted: false, superAdminOnly: false, description: 'UPI Virtual Payment Address' },

  // 3. WhatsApp Business Cloud API (Super Admin Only, Tokens Encrypted)
  WHATSAPP_ENABLED: { category: 'WHATSAPP', isPublic: false, isEncrypted: false, superAdminOnly: true, description: 'Enable WhatsApp Business Cloud API' },
  WHATSAPP_PHONE_ID: { category: 'WHATSAPP', isPublic: false, isEncrypted: false, superAdminOnly: true, description: 'WhatsApp Phone Number ID' },
  WHATSAPP_WABA_ID: { category: 'WHATSAPP', isPublic: false, isEncrypted: false, superAdminOnly: true, description: 'WhatsApp Business Account ID' },
  WHATSAPP_ACCESS_TOKEN: { category: 'WHATSAPP', isPublic: false, isEncrypted: true, superAdminOnly: true, description: 'Permanent Meta Graph API Access Token' },
  WHATSAPP_VERIFY_TOKEN: { category: 'WHATSAPP', isPublic: false, isEncrypted: true, superAdminOnly: true, description: 'Webhook Verification Token' },
  WHATSAPP_API_VERSION: { category: 'WHATSAPP', isPublic: false, isEncrypted: false, superAdminOnly: true, description: 'Meta Graph API Version' },
  WHATSAPP_LAST_TEST_STATUS: { category: 'WHATSAPP', isPublic: false, isEncrypted: false, superAdminOnly: true, description: 'Last connection check status' },
  WHATSAPP_LAST_TEST_AT: { category: 'WHATSAPP', isPublic: false, isEncrypted: false, superAdminOnly: true, description: 'Last connection check timestamp' },

  // 4. Backup & Retention Configuration (Super Admin Only)
  BACKUP_DAILY_ENABLED: { category: 'BACKUP', isPublic: false, isEncrypted: false, superAdminOnly: true, description: 'Enable automated daily backups' },
  BACKUP_DAILY_TIME: { category: 'BACKUP', isPublic: false, isEncrypted: false, superAdminOnly: true, description: 'Daily backup run time (HH:mm)' },
  BACKUP_WEEKLY_ENABLED: { category: 'BACKUP', isPublic: false, isEncrypted: false, superAdminOnly: true, description: 'Enable automated weekly backups' },
  BACKUP_WEEKLY_DAY: { category: 'BACKUP', isPublic: false, isEncrypted: false, superAdminOnly: true, description: 'Weekly backup day of week (0=Sun..6=Sat)' },
  BACKUP_WEEKLY_TIME: { category: 'BACKUP', isPublic: false, isEncrypted: false, superAdminOnly: true, description: 'Weekly backup run time (HH:mm)' },
  BACKUP_RETENTION_DAYS: { category: 'BACKUP', isPublic: false, isEncrypted: false, superAdminOnly: true, description: 'Days to retain backups before pruning' },
  BACKUP_MAX_COUNT: { category: 'BACKUP', isPublic: false, isEncrypted: false, superAdminOnly: true, description: 'Maximum retained backup snapshots' },

  // 5. Security Policy Configuration (Super Admin Only)
  SECURITY_2FA_ENFORCED_ADMINS: { category: 'SECURITY', isPublic: false, isEncrypted: false, superAdminOnly: true, description: 'Require 2FA for Admin & Super Admin users' },
  SECURITY_2FA_METHOD: { category: 'SECURITY', isPublic: false, isEncrypted: false, superAdminOnly: true, description: 'Preferred 2FA verification method' },
  SECURITY_SESSION_TIMEOUT_MINS: { category: 'SECURITY', isPublic: false, isEncrypted: false, superAdminOnly: true, description: 'Session idle timeout in minutes' },
  SECURITY_MAX_LOGIN_ATTEMPTS: { category: 'SECURITY', isPublic: false, isEncrypted: false, superAdminOnly: true, description: 'Failed login alert threshold' },

  // 6. Email & Notification Configuration (Super Admin Only)
  EMAIL_PROVIDER: { category: 'EMAIL', isPublic: false, isEncrypted: false, superAdminOnly: true, description: 'Active email transport provider' },
  SMTP_HOST: { category: 'EMAIL', isPublic: false, isEncrypted: false, superAdminOnly: true, description: 'SMTP server hostname' },
  SMTP_PORT: { category: 'EMAIL', isPublic: false, isEncrypted: false, superAdminOnly: true, description: 'SMTP server port' },
  SMTP_SECURE: { category: 'EMAIL', isPublic: false, isEncrypted: false, superAdminOnly: true, description: 'Use SSL/TLS on SMTP connection' },
  SMTP_USER: { category: 'EMAIL', isPublic: false, isEncrypted: false, superAdminOnly: true, description: 'SMTP authentication username' },
  SMTP_PASS: { category: 'EMAIL', isPublic: false, isEncrypted: true, superAdminOnly: true, description: 'SMTP authentication password' },
  SMTP_SENDER_EMAIL: { category: 'EMAIL', isPublic: false, isEncrypted: false, superAdminOnly: true, description: 'Default From email address' },
  SMTP_SENDER_NAME: { category: 'EMAIL', isPublic: false, isEncrypted: false, superAdminOnly: true, description: 'Default From display name' },
  NOTIFY_ON_INVOICE_CREATED: { category: 'EMAIL', isPublic: false, isEncrypted: false, superAdminOnly: true, description: 'Send email notification on invoice creation' },
  NOTIFY_ON_PAYMENT_RECEIVED: { category: 'EMAIL', isPublic: false, isEncrypted: false, superAdminOnly: true, description: 'Send email notification on payment confirmation' },
  NOTIFY_ON_BACKUP_COMPLETE: { category: 'EMAIL', isPublic: false, isEncrypted: false, superAdminOnly: true, description: 'Notify admins on automated backup status' },
  NOTIFY_ON_LOGIN_ALERT: { category: 'EMAIL', isPublic: false, isEncrypted: false, superAdminOnly: true, description: 'Notify admins on suspicious failed logins' },
  NOTIFY_ON_LEAD_ASSIGNED: { category: 'EMAIL', isPublic: false, isEncrypted: false, superAdminOnly: true, description: 'Notify sales reps when leads are assigned' },
  INVOICE_EMAIL_SUBJECT_TEMPLATE: { category: 'EMAIL', isPublic: false, isEncrypted: false, superAdminOnly: true, description: 'Subject template for invoice emails' },
  INVOICE_EMAIL_BODY_TEMPLATE: { category: 'EMAIL', isPublic: false, isEncrypted: false, superAdminOnly: true, description: 'HTML/text template for invoice emails' },
};

export const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
export const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
export const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;
export const BANK_ACCOUNT_REGEX = /^[0-9]{9,18}$/;
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const TIME_HHMM_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

export const GST_STATE_CODES: Record<string, string> = {
  '01': 'Jammu & Kashmir', '02': 'Himachal Pradesh', '03': 'Punjab', '04': 'Chandigarh',
  '05': 'Uttarakhand', '06': 'Haryana', '07': 'Delhi', '08': 'Rajasthan',
  '09': 'Uttar Pradesh', '10': 'Bihar', '11': 'Sikkim', '12': 'Arunachal Pradesh',
  '13': 'Nagaland', '14': 'Manipur', '15': 'Mizoram', '16': 'Tripura',
  '17': 'Meghalaya', '18': 'Assam', '19': 'West Bengal', '20': 'Jharkhand',
  '21': 'Odisha', '22': 'Chhattisgarh', '23': 'Madhya Pradesh', '24': 'Gujarat',
  '26': 'Dadra & Nagar Haveli and Daman & Diu', '27': 'Maharashtra', '29': 'Karnataka',
  '30': 'Goa', '31': 'Lakshadweep', '32': 'Kerala', '33': 'Tamil Nadu',
  '34': 'Puducherry', '35': 'Andaman & Nicobar Islands', '36': 'Telangana',
  '37': 'Andhra Pradesh', '38': 'Ladakh',
};

export function validateSettingUpdates(
  updates: Record<string, unknown>,
  mergedContext: Record<string, string> = {}
): { valid: boolean; errors: Record<string, string>; normalized: Record<string, string> } {
  const errors: Record<string, string> = {};
  const normalized: Record<string, string> = {};

  for (const [key, rawVal] of Object.entries(updates)) {
    const val = rawVal === null || rawVal === undefined ? '' : String(rawVal).trim();
    normalized[key] = val;
  }

  const effective = { ...mergedContext, ...normalized };

  // Corporate Identity & URLs
  if ('COMPANY_NAME' in normalized && !normalized.COMPANY_NAME) {
    errors.COMPANY_NAME = 'Company Name cannot be empty.';
  }

  for (const urlKey of ['COMPANY_WEBSITE', 'CRM_PORTAL_URL']) {
    if (urlKey in normalized && normalized[urlKey]) {
      try {
        const parsed = new URL(normalized[urlKey]);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          errors[urlKey] = 'URL must start with http:// or https://';
        }
      } catch {
        errors[urlKey] = 'Please enter a valid URL (e.g., https://codesseven.com).';
      }
    }
  }

  for (const emailKey of ['COMPANY_EMAIL', 'SMTP_SENDER_EMAIL']) {
    if (emailKey in normalized && normalized[emailKey] && !EMAIL_REGEX.test(normalized[emailKey])) {
      errors[emailKey] = 'Please enter a valid email address.';
    }
  }

  // GSTIN & PAN
  if ('COMPANY_GSTIN' in normalized && normalized.COMPANY_GSTIN) {
    const gstin = normalized.COMPANY_GSTIN.toUpperCase();
    normalized.COMPANY_GSTIN = gstin;
    if (!GSTIN_REGEX.test(gstin)) {
      errors.COMPANY_GSTIN = 'Invalid GSTIN format. Expected 15 characters (e.g., 27AAAAA0000A1Z5).';
    } else if (!GST_STATE_CODES[gstin.slice(0, 2)]) {
      errors.COMPANY_GSTIN = `Unknown GST state code "${gstin.slice(0, 2)}".`;
    }
  }

  if ('COMPANY_PAN' in normalized && normalized.COMPANY_PAN) {
    const pan = normalized.COMPANY_PAN.toUpperCase();
    normalized.COMPANY_PAN = pan;
    if (!PAN_REGEX.test(pan)) {
      errors.COMPANY_PAN = 'Invalid PAN format. Expected 10 characters (e.g., AAAAA0000A).';
    }
  }

  // Cross-check GSTIN embedded PAN (chars 3-12) against COMPANY_PAN when both present
  const effGstin = (normalized.COMPANY_GSTIN ?? effective.COMPANY_GSTIN ?? '').toUpperCase();
  const effPan = (normalized.COMPANY_PAN ?? effective.COMPANY_PAN ?? '').toUpperCase();
  if (
    ('COMPANY_GSTIN' in normalized || 'COMPANY_PAN' in normalized) &&
    effGstin &&
    effPan &&
    GSTIN_REGEX.test(effGstin) &&
    PAN_REGEX.test(effPan) &&
    effGstin.slice(2, 12) !== effPan
  ) {
    errors.COMPANY_GSTIN = `GSTIN PAN segment (${effGstin.slice(2, 12)}) does not match Company PAN (${effPan}).`;
  }

  // GST percentages
  for (const rateKey of ['DEFAULT_GST_RATE', 'CGST_RATE', 'SGST_RATE', 'IGST_RATE']) {
    if (rateKey in normalized && normalized[rateKey] !== '') {
      const num = Number(normalized[rateKey]);
      if (!Number.isFinite(num) || num < 0 || num > 28) {
        errors[rateKey] = 'GST rate must be between 0% and 28%.';
      }
    }
  }

  const effDefaultGst = Number(normalized.DEFAULT_GST_RATE ?? effective.DEFAULT_GST_RATE ?? '18');
  const effCgst = Number(normalized.CGST_RATE ?? effective.CGST_RATE ?? String(effDefaultGst / 2));
  const effSgst = Number(normalized.SGST_RATE ?? effective.SGST_RATE ?? String(effDefaultGst / 2));
  const effIgst = Number(normalized.IGST_RATE ?? effective.IGST_RATE ?? String(effDefaultGst));

  if (
    ('CGST_RATE' in normalized || 'SGST_RATE' in normalized || 'DEFAULT_GST_RATE' in normalized) &&
    Number.isFinite(effDefaultGst) &&
    Number.isFinite(effCgst) &&
    Number.isFinite(effSgst)
  ) {
    if (Math.abs(effCgst + effSgst - effDefaultGst) > 0.01) {
      errors.CGST_RATE = `CGST (${effCgst}%) + SGST (${effSgst}%) must equal Default GST (${effDefaultGst}%).`;
    }
  }

  if (
    ('IGST_RATE' in normalized || 'DEFAULT_GST_RATE' in normalized) &&
    Number.isFinite(effDefaultGst) &&
    Number.isFinite(effIgst)
  ) {
    if (Math.abs(effIgst - effDefaultGst) > 0.01) {
      errors.IGST_RATE = `IGST (${effIgst}%) must equal Default GST (${effDefaultGst}%).`;
    }
  }

  // Banking validation
  if ('BANK_ACCOUNT_NUMBER' in normalized && normalized.BANK_ACCOUNT_NUMBER) {
    const cleanAcc = normalized.BANK_ACCOUNT_NUMBER.replace(/\s+/g, '');
    normalized.BANK_ACCOUNT_NUMBER = cleanAcc;
    if (!BANK_ACCOUNT_REGEX.test(cleanAcc)) {
      errors.BANK_ACCOUNT_NUMBER = 'Bank Account Number must be 9 to 18 digits.';
    }
  }

  if ('BANK_IFSC' in normalized && normalized.BANK_IFSC) {
    const ifsc = normalized.BANK_IFSC.toUpperCase();
    normalized.BANK_IFSC = ifsc;
    if (!IFSC_REGEX.test(ifsc)) {
      errors.BANK_IFSC = 'Invalid IFSC code. Expected 11 characters (e.g., HDFC0001234).';
    }
  }

  // SMTP validation
  if ('SMTP_PORT' in normalized && normalized.SMTP_PORT !== '') {
    const port = Number(normalized.SMTP_PORT);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      errors.SMTP_PORT = 'SMTP Port must be an integer between 1 and 65535.';
    }
  }

  // Backup schedule & retention validation
  if ('BACKUP_DAILY_TIME' in normalized && normalized.BACKUP_DAILY_TIME && !TIME_HHMM_REGEX.test(normalized.BACKUP_DAILY_TIME)) {
    errors.BACKUP_DAILY_TIME = 'Daily backup time must be in HH:mm (24h) format.';
  }
  if ('BACKUP_WEEKLY_TIME' in normalized && normalized.BACKUP_WEEKLY_TIME && !TIME_HHMM_REGEX.test(normalized.BACKUP_WEEKLY_TIME)) {
    errors.BACKUP_WEEKLY_TIME = 'Weekly backup time must be in HH:mm (24h) format.';
  }
  if ('BACKUP_WEEKLY_DAY' in normalized && normalized.BACKUP_WEEKLY_DAY !== '') {
    const day = Number(normalized.BACKUP_WEEKLY_DAY);
    if (!Number.isInteger(day) || day < 0 || day > 6) {
      errors.BACKUP_WEEKLY_DAY = 'Weekly backup day must be between 0 (Sunday) and 6 (Saturday).';
    }
  }
  if ('BACKUP_RETENTION_DAYS' in normalized && normalized.BACKUP_RETENTION_DAYS !== '') {
    const days = Number(normalized.BACKUP_RETENTION_DAYS);
    if (!Number.isInteger(days) || days < 1 || days > 3650) {
      errors.BACKUP_RETENTION_DAYS = 'Retention period must be between 1 and 3650 days.';
    }
  }
  if ('BACKUP_MAX_COUNT' in normalized && normalized.BACKUP_MAX_COUNT !== '') {
    const maxCount = Number(normalized.BACKUP_MAX_COUNT);
    if (!Number.isInteger(maxCount) || maxCount < 1 || maxCount > 500) {
      errors.BACKUP_MAX_COUNT = 'Max snapshots must be between 1 and 500.';
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    normalized,
  };
}
