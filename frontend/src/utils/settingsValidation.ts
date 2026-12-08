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

export function validateSettingsForm(settings: Record<string, string>): Record<string, string> {
  const errors: Record<string, string> = {};

  if (!settings.COMPANY_NAME?.trim()) {
    errors.COMPANY_NAME = 'Company Name is required.';
  }

  for (const urlKey of ['COMPANY_WEBSITE', 'CRM_PORTAL_URL']) {
    const val = settings[urlKey]?.trim();
    if (val) {
      try {
        const u = new URL(val);
        if (u.protocol !== 'http:' && u.protocol !== 'https:') {
          errors[urlKey] = 'URL must begin with http:// or https://';
        }
      } catch {
        errors[urlKey] = 'Enter a valid URL (e.g., https://codesseven.com).';
      }
    }
  }

  for (const emailKey of ['COMPANY_EMAIL', 'SMTP_SENDER_EMAIL']) {
    const val = settings[emailKey]?.trim();
    if (val && !EMAIL_REGEX.test(val)) {
      errors[emailKey] = 'Enter a valid email address.';
    }
  }

  const gstin = (settings.COMPANY_GSTIN || '').trim().toUpperCase();
  const pan = (settings.COMPANY_PAN || '').trim().toUpperCase();

  if (gstin) {
    if (!GSTIN_REGEX.test(gstin)) {
      errors.COMPANY_GSTIN = 'Invalid 15-character GSTIN (e.g., 27AAAAA0000A1Z5).';
    } else if (!GST_STATE_CODES[gstin.slice(0, 2)]) {
      errors.COMPANY_GSTIN = `Unknown GST state code "${gstin.slice(0, 2)}".`;
    }
  }

  if (pan && !PAN_REGEX.test(pan)) {
    errors.COMPANY_PAN = 'Invalid 10-character PAN (e.g., AAAAA0000A).';
  }

  if (gstin && pan && GSTIN_REGEX.test(gstin) && PAN_REGEX.test(pan) && gstin.slice(2, 12) !== pan) {
    errors.COMPANY_GSTIN = `GSTIN embedded PAN (${gstin.slice(2, 12)}) does not match Company PAN (${pan}).`;
  }

  const defGst = Number(settings.DEFAULT_GST_RATE ?? '18');
  const cgst = Number(settings.CGST_RATE ?? String(defGst / 2));
  const sgst = Number(settings.SGST_RATE ?? String(defGst / 2));
  const igst = Number(settings.IGST_RATE ?? String(defGst));

  if (!Number.isFinite(defGst) || defGst < 0 || defGst > 28) {
    errors.DEFAULT_GST_RATE = 'Default GST rate must be between 0% and 28%.';
  }
  if (!Number.isFinite(cgst) || cgst < 0 || cgst > 28) {
    errors.CGST_RATE = 'CGST rate must be between 0% and 28%.';
  }
  if (!Number.isFinite(sgst) || sgst < 0 || sgst > 28) {
    errors.SGST_RATE = 'SGST rate must be between 0% and 28%.';
  }
  if (!Number.isFinite(igst) || igst < 0 || igst > 28) {
    errors.IGST_RATE = 'IGST rate must be between 0% and 28%.';
  }
  if (Number.isFinite(defGst) && Number.isFinite(cgst) && Number.isFinite(sgst) && Math.abs(cgst + sgst - defGst) > 0.01) {
    errors.CGST_RATE = `CGST (${cgst}%) + SGST (${sgst}%) must equal Default GST (${defGst}%).`;
  }
  if (Number.isFinite(defGst) && Number.isFinite(igst) && Math.abs(igst - defGst) > 0.01) {
    errors.IGST_RATE = `IGST (${igst}%) must equal Default GST (${defGst}%).`;
  }

  const acc = (settings.BANK_ACCOUNT_NUMBER || '').replace(/\s+/g, '');
  if (acc && !BANK_ACCOUNT_REGEX.test(acc)) {
    errors.BANK_ACCOUNT_NUMBER = 'Account number must be 9 to 18 digits.';
  }

  const ifsc = (settings.BANK_IFSC || '').trim().toUpperCase();
  if (ifsc && !IFSC_REGEX.test(ifsc)) {
    errors.BANK_IFSC = 'Invalid IFSC code (e.g., HDFC0001234).';
  }

  if (settings.SMTP_PORT !== undefined && settings.SMTP_PORT !== '') {
    const port = Number(settings.SMTP_PORT);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      errors.SMTP_PORT = 'SMTP port must be between 1 and 65535.';
    }
  }

  if (settings.BACKUP_DAILY_TIME && !TIME_HHMM_REGEX.test(settings.BACKUP_DAILY_TIME)) {
    errors.BACKUP_DAILY_TIME = 'Use HH:mm 24-hour format.';
  }
  if (settings.BACKUP_WEEKLY_TIME && !TIME_HHMM_REGEX.test(settings.BACKUP_WEEKLY_TIME)) {
    errors.BACKUP_WEEKLY_TIME = 'Use HH:mm 24-hour format.';
  }

  return errors;
}
