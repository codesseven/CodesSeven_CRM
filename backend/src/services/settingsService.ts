import fs from 'fs';
import path from 'path';
import { Role } from '@prisma/client';
import { prisma } from '../config/prisma';
import {
  decryptSecret,
  encryptSecret,
  isMaskedPlaceholder,
  maskSecret,
} from '../utils/cryptoUtil';
import { SETTING_DEFINITIONS } from '../utils/settingsValidation';
import { CompanyBrandInfo, DEFAULT_BRAND } from './pdfService';
import { ModuleKey } from '../config/rbacCatalog';
import { RbacService } from './rbacService';

export const BRAND_ASSET_STORAGE_DIR = path.resolve(__dirname, '../../private_storage/brand-assets');
if (!fs.existsSync(BRAND_ASSET_STORAGE_DIR)) {
  fs.mkdirSync(BRAND_ASSET_STORAGE_DIR, { recursive: true });
}

export const DEFAULT_INVOICE_EMAIL_SUBJECT =
  'Tax Invoice: {{invoiceId}} from {{companyName}}';

export const DEFAULT_INVOICE_EMAIL_BODY = `<p>Dear <strong>{{contactPerson}}</strong>,</p>
<p>Please find attached Tax Invoice <strong>{{invoiceId}}</strong> for services rendered by {{companyName}}.</p>
<div style="background-color: #f8fafc; border-left: 4px solid #1575f7; padding: 12px 16px; margin: 16px 0;">
  <p style="margin: 0;"><strong>Invoice Number:</strong> {{invoiceId}}</p>
  <p style="margin: 4px 0 0 0;"><strong>Total Amount:</strong> ₹{{totalAmount}}</p>
  <p style="margin: 4px 0 0 0;"><strong>Due Date:</strong> {{dueDate}}</p>
  <p style="margin: 4px 0 0 0;"><strong>Balance Due:</strong> ₹{{balanceAmount}}</p>
</div>
<p>Payment can be made via Direct Bank Transfer (NEFT/RTGS/IMPS) or UPI as detailed in the invoice.</p>
<p style="margin-top: 20px;">Thank you for your business,<br/><strong>{{companyName}} Finance &amp; Accounts</strong></p>`;

const DEFAULT_SETTINGS_VALUES: Record<string, string> = {
  COMPANY_NAME: DEFAULT_BRAND.name,
  COMPANY_TAGLINE: DEFAULT_BRAND.tagline,
  COMPANY_WEBSITE: DEFAULT_BRAND.website,
  CRM_PORTAL_URL: process.env.APP_URL || 'http://localhost:5173',
  COMPANY_ADDRESS: DEFAULT_BRAND.address,
  COMPANY_EMAIL: DEFAULT_BRAND.email,
  COMPANY_PHONE: DEFAULT_BRAND.phone,
  AUTHORIZED_PERSON_NAME: 'Authorized Signatory',
  COMPANY_LOGO_PATH: '',
  COMPANY_SIGNATURE_PATH: '',
  COMPANY_STAMP_PATH: '',
  COMPANY_GSTIN: DEFAULT_BRAND.gstin,
  COMPANY_PAN: DEFAULT_BRAND.pan,
  DEFAULT_GST_RATE: '18',
  CGST_RATE: '9',
  SGST_RATE: '9',
  IGST_RATE: '18',
  TAX_AUTO_SPLIT: 'true',
  BANK_NAME: DEFAULT_BRAND.bankName,
  BANK_ACCOUNT_NUMBER: DEFAULT_BRAND.bankAccount,
  BANK_IFSC: DEFAULT_BRAND.bankIfsc,
  BANK_ACCOUNT_NAME: DEFAULT_BRAND.name,
  BANK_BRANCH: DEFAULT_BRAND.bankBranch,
  UPI_ID: DEFAULT_BRAND.upiId,
  WHATSAPP_ENABLED: process.env.WHATSAPP_API_ENABLED === 'true' ? 'true' : 'false',
  WHATSAPP_PHONE_ID: process.env.WHATSAPP_PHONE_NUMBER_ID || '',
  WHATSAPP_WABA_ID: process.env.WHATSAPP_BUSINESS_ACCOUNT_ID || '',
  WHATSAPP_ACCESS_TOKEN: process.env.WHATSAPP_ACCESS_TOKEN ? encryptSecret(process.env.WHATSAPP_ACCESS_TOKEN) : '',
  WHATSAPP_VERIFY_TOKEN: process.env.WHATSAPP_VERIFY_TOKEN ? encryptSecret(process.env.WHATSAPP_VERIFY_TOKEN) : '',
  WHATSAPP_API_VERSION: process.env.WHATSAPP_API_VERSION || 'v21.0',
  WHATSAPP_LAST_TEST_STATUS: 'NOT_CONFIGURED',
  WHATSAPP_LAST_TEST_AT: '',
  BACKUP_DAILY_ENABLED: 'true',
  BACKUP_DAILY_TIME: '02:00',
  BACKUP_WEEKLY_ENABLED: 'true',
  BACKUP_WEEKLY_DAY: '0',
  BACKUP_WEEKLY_TIME: '03:00',
  BACKUP_RETENTION_DAYS: '30',
  BACKUP_MAX_COUNT: '50',
  SECURITY_2FA_ENFORCED_ADMINS: 'false',
  SECURITY_2FA_METHOD: 'TOTP',
  SECURITY_SESSION_TIMEOUT_MINS: '15',
  SECURITY_MAX_LOGIN_ATTEMPTS: '5',
  EMAIL_PROVIDER: process.env.EMAIL_PROVIDER || 'smtp',
  SMTP_HOST: process.env.SMTP_HOST || 'smtp.gmail.com',
  SMTP_PORT: process.env.SMTP_PORT || '587',
  SMTP_SECURE: process.env.SMTP_SECURE || 'false',
  SMTP_USER: process.env.SMTP_USER || '',
  SMTP_PASS: process.env.SMTP_PASS ? encryptSecret(process.env.SMTP_PASS) : '',
  SMTP_SENDER_EMAIL: DEFAULT_BRAND.email,
  SMTP_SENDER_NAME: DEFAULT_BRAND.name,
  NOTIFY_ON_INVOICE_CREATED: 'true',
  NOTIFY_ON_PAYMENT_RECEIVED: 'true',
  NOTIFY_ON_BACKUP_COMPLETE: 'true',
  NOTIFY_ON_LOGIN_ALERT: 'true',
  NOTIFY_ON_LEAD_ASSIGNED: 'true',
  INVOICE_EMAIL_SUBJECT_TEMPLATE: DEFAULT_INVOICE_EMAIL_SUBJECT,
  INVOICE_EMAIL_BODY_TEMPLATE: DEFAULT_INVOICE_EMAIL_BODY,
};

export function resolveBrandAssetDiskPath(filename?: string | null): string | null {
  if (!filename) return null;
  const safeName = path.basename(String(filename));
  if (!safeName || safeName === '.' || safeName === '..') return null;

  const fullPath = path.resolve(BRAND_ASSET_STORAGE_DIR, safeName);
  if (!fullPath.startsWith(BRAND_ASSET_STORAGE_DIR + path.sep)) return null;
  if (fs.existsSync(fullPath)) return fullPath;
  return null;
}

export class SettingsService {
  /**
   * Ensure default system setting keys exist without overwriting existing customizations.
   */
  static async ensureDefaultSettings(): Promise<void> {
    try {
      const existing = await prisma.systemSetting.findMany({ select: { key: true } });
      const existingKeys = new Set(existing.map((e) => e.key));

      for (const [key, defaultValue] of Object.entries(DEFAULT_SETTINGS_VALUES)) {
        if (existingKeys.has(key)) continue;
        const def = SETTING_DEFINITIONS[key];
        await prisma.systemSetting.create({
          data: {
            key,
            value: defaultValue,
            category: def?.category || 'GENERAL',
            description: def?.description || null,
            isPublic: def?.isPublic ?? false,
            isEncrypted: def?.isEncrypted ?? false,
          },
        });
      }
    } catch (err) {
      console.warn('[SettingsService] Failed to ensure default settings:', err);
    }
  }

  static getModuleKeyForSetting(key: string, fallbackCategory?: string): ModuleKey {
    const category = SETTING_DEFINITIONS[key]?.category || fallbackCategory || 'GENERAL';
    switch (category) {
      case 'BRAND':
        return 'SETTINGS_BRANDING';
      case 'TAX':
      case 'PAYMENT':
        return 'SETTINGS_GST_BANKING';
      case 'WHATSAPP':
        return 'SETTINGS_WHATSAPP';
      case 'EMAIL':
        return 'SETTINGS_EMAIL';
      case 'BACKUP':
        return 'SETTINGS_BACKUPS';
      case 'SECURITY':
        return 'SETTINGS_SECURITY';
      default:
        return 'SETTINGS_BRANDING';
    }
  }

  /**
   * Return settings filtered by caller's dynamic RBAC section View permissions, with encrypted values masked.
   */
  static async getSettingsForRole(role?: Role, userId?: string): Promise<{
    settings: Record<string, string>;
    secretFlags: Record<string, boolean>;
    raw: any[];
  }> {
    await this.ensureDefaultSettings();

    const isSuperAdmin = role === Role.SUPER_ADMIN;
    const rolePerms = role
      ? (await RbacService.getEffectivePermissionsForUser(userId, role)).effective
      : null;

    const allRows = await prisma.systemSetting.findMany({
      orderBy: { key: 'asc' },
    });

    const settings: Record<string, string> = {};
    const secretFlags: Record<string, boolean> = {};
    const raw: any[] = [];

    for (const row of allRows) {
      const def = SETTING_DEFINITIONS[row.key];
      const modKey = this.getModuleKeyForSetting(row.key, def?.category || row.category);

      if (!isSuperAdmin) {
        if (!rolePerms?.[modKey]?.view) continue;
      }

      const isEnc = def?.isEncrypted || row.isEncrypted;
      let exposedVal = row.value;

      if (isEnc) {
        const plain = decryptSecret(row.value);
        secretFlags[row.key] = Boolean(plain);
        exposedVal = plain ? maskSecret(plain) : '';
      }

      settings[row.key] = exposedVal;
      raw.push({
        ...row,
        value: exposedVal,
        hasSecret: isEnc ? Boolean(secretFlags[row.key]) : undefined,
      });
    }

    return { settings, secretFlags, raw };
  }

  /**
   * Persist validated settings updates, encrypting sensitive fields at rest.
   */
  static async updateSettings(
    updates: Record<string, string>,
    updatedById: string
  ): Promise<{ changedKeys: string[]; previousSnapshot: Record<string, string>; nextSnapshot: Record<string, string> }> {
    const existingRows = await prisma.systemSetting.findMany({
      where: { key: { in: Object.keys(updates) } },
    });
    const existingMap = new Map(existingRows.map((r) => [r.key, r]));

    const changedKeys: string[] = [];
    const previousSnapshot: Record<string, string> = {};
    const nextSnapshot: Record<string, string> = {};

    for (const [key, rawValue] of Object.entries(updates)) {
      const def = SETTING_DEFINITIONS[key];
      const isEnc = def?.isEncrypted ?? false;
      const existing = existingMap.get(key);
      const valStr = rawValue === null || rawValue === undefined ? '' : String(rawValue);

      // If client sent back the masked placeholder for a secret key, keep existing encrypted value untouched
      if (isEnc && isMaskedPlaceholder(valStr)) {
        continue;
      }

      const storedValue = isEnc && valStr ? encryptSecret(valStr) : valStr;
      const prevVal = existing?.value ?? '';

      if (prevVal !== storedValue) {
        changedKeys.push(key);
        previousSnapshot[key] = isEnc ? (prevVal ? '[REDACTED]' : '') : prevVal;
        nextSnapshot[key] = isEnc ? (storedValue ? '[REDACTED]' : '') : storedValue;
      }

      await prisma.systemSetting.upsert({
        where: { key },
        update: {
          value: storedValue,
          category: def?.category || existing?.category || 'GENERAL',
          description: def?.description || existing?.description || null,
          isPublic: def?.isPublic ?? existing?.isPublic ?? false,
          isEncrypted: isEnc,
          updatedById,
        },
        create: {
          key,
          value: storedValue,
          category: def?.category || 'GENERAL',
          description: def?.description || null,
          isPublic: def?.isPublic ?? false,
          isEncrypted: isEnc,
          updatedById,
        },
      });
    }

    return { changedKeys, previousSnapshot, nextSnapshot };
  }

  static async getRawMap(): Promise<Record<string, string>> {
    const rows = await prisma.systemSetting.findMany();
    const map: Record<string, string> = { ...DEFAULT_SETTINGS_VALUES };
    for (const row of rows) {
      const def = SETTING_DEFINITIONS[row.key];
      if (def?.isEncrypted || row.isEncrypted) {
        map[row.key] = decryptSecret(row.value);
      } else {
        map[row.key] = row.value;
      }
    }
    return map;
  }

  /**
   * Build live CompanyBrandInfo from PostgreSQL SystemSettings for PDFs, Invoices, Quotations & Emails.
   */
  static async getBrandInfo(): Promise<CompanyBrandInfo> {
    const m = await this.getRawMap();

    return {
      name: m.COMPANY_NAME || DEFAULT_BRAND.name,
      tagline: m.COMPANY_TAGLINE || DEFAULT_BRAND.tagline,
      website: m.COMPANY_WEBSITE || DEFAULT_BRAND.website,
      crmUrl: m.CRM_PORTAL_URL || process.env.APP_URL || 'http://localhost:5173',
      email: m.COMPANY_EMAIL || DEFAULT_BRAND.email,
      phone: m.COMPANY_PHONE || DEFAULT_BRAND.phone,
      address: m.COMPANY_ADDRESS || DEFAULT_BRAND.address,
      authorizedPersonName: m.AUTHORIZED_PERSON_NAME || 'Authorized Signatory',
      gstin: m.COMPANY_GSTIN || DEFAULT_BRAND.gstin,
      pan: m.COMPANY_PAN || DEFAULT_BRAND.pan,
      defaultGstRate: Number(m.DEFAULT_GST_RATE) || 18,
      cgstRate: Number(m.CGST_RATE) || 9,
      sgstRate: Number(m.SGST_RATE) || 9,
      igstRate: Number(m.IGST_RATE) || 18,
      bankName: m.BANK_NAME || DEFAULT_BRAND.bankName,
      bankAccount: m.BANK_ACCOUNT_NUMBER || DEFAULT_BRAND.bankAccount,
      bankAccountName: m.BANK_ACCOUNT_NAME || m.COMPANY_NAME || DEFAULT_BRAND.name,
      bankIfsc: m.BANK_IFSC || DEFAULT_BRAND.bankIfsc,
      bankBranch: m.BANK_BRANCH || DEFAULT_BRAND.bankBranch,
      upiId: m.UPI_ID || DEFAULT_BRAND.upiId,
      logoPath: resolveBrandAssetDiskPath(m.COMPANY_LOGO_PATH),
      signaturePath: resolveBrandAssetDiskPath(m.COMPANY_SIGNATURE_PATH),
      stampPath: resolveBrandAssetDiskPath(m.COMPANY_STAMP_PATH),
    };
  }

  static async getDefaultGstRate(): Promise<number> {
    const row = await prisma.systemSetting.findUnique({ where: { key: 'DEFAULT_GST_RATE' } });
    const parsed = Number(row?.value);
    return Number.isFinite(parsed) && parsed >= 0 && parsed <= 28 ? parsed : 18;
  }

  static async getWhatsAppConfig(): Promise<{
    enabled: boolean;
    phoneNumberId: string;
    wabaId: string;
    accessToken: string;
    verifyToken: string;
    apiVersion: string;
    lastTestStatus: string;
    lastTestAt: string;
  }> {
    const m = await this.getRawMap();
    return {
      enabled: (m.WHATSAPP_ENABLED || (process.env.WHATSAPP_API_ENABLED === 'true' ? 'true' : 'false')) === 'true',
      phoneNumberId: m.WHATSAPP_PHONE_ID || process.env.WHATSAPP_PHONE_NUMBER_ID || '',
      wabaId: m.WHATSAPP_WABA_ID || process.env.WHATSAPP_BUSINESS_ACCOUNT_ID || '',
      accessToken: m.WHATSAPP_ACCESS_TOKEN || process.env.WHATSAPP_ACCESS_TOKEN || '',
      verifyToken:
        m.WHATSAPP_VERIFY_TOKEN ||
        process.env.WHATSAPP_VERIFY_TOKEN ||
        'codesseven_crm_whatsapp_verify_token_2026',
      apiVersion: m.WHATSAPP_API_VERSION || process.env.WHATSAPP_API_VERSION || 'v21.0',
      lastTestStatus: m.WHATSAPP_LAST_TEST_STATUS || 'NOT_CONFIGURED',
      lastTestAt: m.WHATSAPP_LAST_TEST_AT || '',
    };
  }

  static async getEmailConfig(): Promise<{
    provider: string;
    smtpHost: string;
    smtpPort: number;
    smtpSecure: boolean;
    smtpUser: string;
    smtpPass: string;
    senderEmail: string;
    senderName: string;
    resendApiKey: string;
    invoiceSubjectTemplate: string;
    invoiceBodyTemplate: string;
    notifications: {
      invoiceCreated: boolean;
      paymentReceived: boolean;
      backupComplete: boolean;
      loginAlert: boolean;
      leadAssigned: boolean;
    };
  }> {
    const m = await this.getRawMap();
    return {
      provider: m.EMAIL_PROVIDER || process.env.EMAIL_PROVIDER || 'smtp',
      smtpHost: m.SMTP_HOST || process.env.SMTP_HOST || 'smtp.gmail.com',
      smtpPort: Number(m.SMTP_PORT || process.env.SMTP_PORT || 587) || 587,
      smtpSecure: (m.SMTP_SECURE || process.env.SMTP_SECURE || 'false') === 'true',
      smtpUser: m.SMTP_USER || process.env.SMTP_USER || '',
      smtpPass: m.SMTP_PASS || process.env.SMTP_PASS || '',
      senderEmail: m.SMTP_SENDER_EMAIL || m.COMPANY_EMAIL || 'info@codesseven.com',
      senderName: m.SMTP_SENDER_NAME || m.COMPANY_NAME || 'CodesSeven Technologies',
      resendApiKey: process.env.RESEND_API_KEY || '',
      invoiceSubjectTemplate: m.INVOICE_EMAIL_SUBJECT_TEMPLATE || DEFAULT_INVOICE_EMAIL_SUBJECT,
      invoiceBodyTemplate: m.INVOICE_EMAIL_BODY_TEMPLATE || DEFAULT_INVOICE_EMAIL_BODY,
      notifications: {
        invoiceCreated: m.NOTIFY_ON_INVOICE_CREATED !== 'false',
        paymentReceived: m.NOTIFY_ON_PAYMENT_RECEIVED !== 'false',
        backupComplete: m.NOTIFY_ON_BACKUP_COMPLETE !== 'false',
        loginAlert: m.NOTIFY_ON_LOGIN_ALERT !== 'false',
        leadAssigned: m.NOTIFY_ON_LEAD_ASSIGNED !== 'false',
      },
    };
  }

  static async getBackupConfig(): Promise<{
    dailyEnabled: boolean;
    dailyTime: string;
    weeklyEnabled: boolean;
    weeklyDay: number;
    weeklyTime: string;
    retentionDays: number;
    maxCount: number;
  }> {
    const m = await this.getRawMap();
    return {
      dailyEnabled: m.BACKUP_DAILY_ENABLED !== 'false',
      dailyTime: m.BACKUP_DAILY_TIME || '02:00',
      weeklyEnabled: m.BACKUP_WEEKLY_ENABLED !== 'false',
      weeklyDay: Math.min(6, Math.max(0, parseInt(m.BACKUP_WEEKLY_DAY || '0', 10) || 0)),
      weeklyTime: m.BACKUP_WEEKLY_TIME || '03:00',
      retentionDays: Math.max(1, parseInt(m.BACKUP_RETENTION_DAYS || '30', 10) || 30),
      maxCount: Math.max(1, parseInt(m.BACKUP_MAX_COUNT || '50', 10) || 50),
    };
  }

  static async getSecurityPolicy(): Promise<{
    enforce2faAdmins: boolean;
    preferred2faMethod: string;
    sessionTimeoutMins: number;
    maxLoginAttempts: number;
  }> {
    const m = await this.getRawMap();
    return {
      enforce2faAdmins: m.SECURITY_2FA_ENFORCED_ADMINS === 'true',
      preferred2faMethod: m.SECURITY_2FA_METHOD || 'TOTP',
      sessionTimeoutMins: Math.max(5, parseInt(m.SECURITY_SESSION_TIMEOUT_MINS || '15', 10) || 15),
      maxLoginAttempts: Math.max(3, parseInt(m.SECURITY_MAX_LOGIN_ATTEMPTS || '5', 10) || 5),
    };
  }
}
