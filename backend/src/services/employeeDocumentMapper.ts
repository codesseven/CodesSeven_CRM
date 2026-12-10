import { CompanyBrandInfo } from './pdfService';

export interface EmployeeSnapshotInput {
  id: string;
  employeeId?: string | null;
  name: string;
  email: string;
  phone?: string | null;
  avatarUrl?: string | null;
  createdAt?: Date | string;
  employeeProfile?: {
    designation?: string | null;
    department?: string | null;
    joiningDate?: Date | string | null;
    employmentStatus?: string | null;
    employmentType?: string | null;
    workLocation?: string | null;
    monthlySalary?: number | null;
    ctcAnnual?: number | null;
    internshipDuration?: string | null;
    internshipEndDate?: Date | string | null;
    probationPeriod?: string | null;
    lastWorkingDate?: Date | string | null;
    relievingDate?: Date | string | null;
    bloodGroup?: string | null;
    personalEmail?: string | null;
    address?: string | null;
    emergencyContact?: string | null;
    authorizedSignatory?: string | null;
    signatoryDesignation?: string | null;
    reportingManager?: {
      id: string;
      name: string;
      employeeId?: string | null;
    } | null;
  } | null;
}

export function formatReadableDate(val?: Date | string | null, fallback = 'To Be Confirmed'): string {
  if (!val) return fallback;
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return fallback;
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatInrAmount(amount?: number | null, fallback = 'As per company policy'): string {
  if (amount === undefined || amount === null || !Number.isFinite(Number(amount)) || Number(amount) <= 0) {
    return fallback;
  }
  return `INR ${Number(amount).toLocaleString('en-IN')}`;
}

export function computeEmploymentDuration(
  start?: Date | string | null,
  end?: Date | string | null
): string {
  if (!start) return 'N/A';
  const s = new Date(start);
  const e = end ? new Date(end) : new Date();
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime()) || e < s) return 'N/A';

  let months = (e.getFullYear() - s.getFullYear()) * 12 + (e.getMonth() - s.getMonth());
  if (e.getDate() < s.getDate()) months = Math.max(0, months - 1);
  const years = Math.floor(months / 12);
  const remMonths = months % 12;

  const parts: string[] = [];
  if (years > 0) parts.push(`${years} Year${years > 1 ? 's' : ''}`);
  if (remMonths > 0) parts.push(`${remMonths} Month${remMonths > 1 ? 's' : ''}`);
  if (parts.length === 0) {
    const days = Math.max(1, Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)));
    return `${days} Day${days > 1 ? 's' : ''}`;
  }
  return parts.join(' ');
}

export function formatEmploymentTypeLabel(raw?: string | null): string {
  switch ((raw || 'FULL_TIME').toUpperCase()) {
    case 'PART_TIME':
      return 'Part-Time';
    case 'INTERN':
      return 'Internship';
    case 'CONTRACT':
      return 'Contract';
    default:
      return 'Full-Time';
  }
}

export function buildEmployeePlaceholderMap(
  emp: EmployeeSnapshotInput,
  brand: CompanyBrandInfo,
  options?: {
    documentNumber?: string;
    extraData?: Record<string, unknown>;
    customBranding?: Record<string, unknown> | null;
  }
): Record<string, string> {
  const prof = emp.employeeProfile || {};
  const extra = options?.extraData || {};
  const custom = options?.customBranding || {};

  const empCode = emp.employeeId || emp.id.slice(0, 8).toUpperCase();
  const joining = prof.joiningDate || emp.createdAt;
  const lastWorking = (extra.lastWorkingDate as string) || prof.lastWorkingDate || null;
  const relieving = (extra.relievingDate as string) || prof.relievingDate || lastWorking || null;
  const internEnd = (extra.internshipEndDate as string) || prof.internshipEndDate || null;

  const monthlyNum =
    prof.monthlySalary && Number(prof.monthlySalary) > 0 ? Number(prof.monthlySalary) : null;
  const ctcNum =
    prof.ctcAnnual && Number(prof.ctcAnnual) > 0
      ? Number(prof.ctcAnnual)
      : monthlyNum
      ? monthlyNum * 12
      : null;

  const deductionsNum = Math.max(0, Number(extra.deductionsAmount || 0) || 0);
  const basicNum = monthlyNum ? Math.round(monthlyNum * 0.5) : null;
  const allowancesNum = monthlyNum && basicNum !== null ? Math.max(0, monthlyNum - basicNum) : null;
  const netNum = monthlyNum ? Math.max(0, monthlyNum - deductionsNum) : null;

  const newSalaryNum = Number(extra.newSalary || 0);

  const companyName = String(custom.companyName || brand.name || 'CodesSeven Technologies');
  const companyAddress = String(custom.companyAddress || brand.address || '');
  const authorizedSignatory = String(
    custom.authorizedSignatory ||
      prof.authorizedSignatory ||
      brand.authorizedPersonName ||
      'Authorized Signatory'
  );
  const signatoryDesignation = String(
    custom.signatoryDesignation || prof.signatoryDesignation || 'Managing Director / HR Authority'
  );

  const issueDate = formatReadableDate(new Date());
  const salaryMonthDefault = new Date().toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
  });

  const docNum = options?.documentNumber || 'DRAFT-PREVIEW';

  return {
    employee_name: emp.name,
    employee_id: empCode,
    personal_email: prof.personalEmail || emp.email,
    company_email: emp.email,
    mobile_number: emp.phone || 'Not Provided',
    current_address: prof.address || 'On Company Record',
    designation: prof.designation || 'Software Engineer',
    department: prof.department || 'Technology & Sales',
    employment_type: formatEmploymentTypeLabel(prof.employmentType),
    joining_date: formatReadableDate(joining),
    reporting_manager: prof.reportingManager?.name || 'Management',
    work_location: prof.workLocation || 'Pune, Maharashtra',
    salary: monthlyNum
      ? `${formatInrAmount(monthlyNum)} / month`
      : 'As per HR compensation schedule',
    annual_ctc: ctcNum ? `${formatInrAmount(ctcNum)} / annum` : 'As per HR compensation schedule',
    basic_pay: basicNum ? formatInrAmount(basicNum) : 'N/A',
    allowances_pay: allowancesNum !== null ? formatInrAmount(allowancesNum) : 'N/A',
    deductions_amount: formatInrAmount(deductionsNum, 'INR 0'),
    net_salary: netNum !== null ? formatInrAmount(netNum) : 'N/A',
    internship_duration: String(
      extra.internshipDuration || prof.internshipDuration || '6 Months'
    ),
    internship_end_date: formatReadableDate(internEnd),
    probation_period: prof.probationPeriod || '3 Months',
    last_working_date: formatReadableDate(lastWorking),
    relieving_date: formatReadableDate(relieving),
    employment_duration: computeEmploymentDuration(joining, relieving || lastWorking || new Date()),
    blood_group: String(extra.bloodGroup || prof.bloodGroup || 'Not Specified'),
    company_name: companyName,
    company_logo: brand.logoPath ? 'Embedded Company Logo' : companyName,
    company_address: companyAddress,
    company_phone: brand.phone || '',
    company_email_official: brand.email || '',
    company_website: brand.website || '',
    authorized_signatory: authorizedSignatory,
    signatory_designation: signatoryDesignation,
    document_number: docNum,
    offer_ref: `OFFER/${empCode}/${new Date().getFullYear()}`,
    issue_date: issueDate,
    salary_month: String(extra.salaryMonth || salaryMonthDefault),
    new_salary:
      Number.isFinite(newSalaryNum) && newSalaryNum > 0
        ? `${formatInrAmount(newSalaryNum)} / month`
        : monthlyNum
        ? `${formatInrAmount(monthlyNum)} / month`
        : 'As revised by management',
    new_designation: String(extra.newDesignation || prof.designation || 'Senior Associate'),
    effective_date: formatReadableDate(
      (extra.effectiveDate as string) || new Date(),
      issueDate
    ),
    performance_remarks: String(
      extra.performanceRemarks ||
        'During the tenure, the candidate demonstrated strong technical aptitude, punctuality, and collaborative problem-solving skills.'
    ),
    handover_notes: String(
      extra.handoverNotes ||
        'All assigned project deliverables, repositories, documentation, and company IT assets have been handed over satisfactorily to the reporting manager.'
    ),
    noc_purpose: String(
      extra.nocPurpose ||
        'International travel / visa application / academic examination as requested by the employee.'
    ),
    appreciation_reason: String(
      extra.appreciationReason ||
        'Demonstrating exemplary ownership, high-quality execution, and commitment to client and team success.'
    ),
    extension_duration: String(extra.extensionDuration || '3 Months'),
    extension_end_date: formatReadableDate((extra.extensionEndDate as string) || null),
  };
}

export function renderPlaceholderTemplate(
  templateText: string,
  placeholders: Record<string, string>
): string {
  if (!templateText) return '';
  return templateText.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, key: string) => {
    const val = placeholders[key];
    return val !== undefined ? val : '';
  });
}

export function isTemplateEligibleForEmployee(
  applicableTypes: unknown,
  employmentType?: string | null
): boolean {
  const list = Array.isArray(applicableTypes) ? applicableTypes.map((x) => String(x).toUpperCase()) : ['ALL'];
  if (list.includes('ALL')) return true;
  const empType = (employmentType || 'FULL_TIME').toUpperCase();
  return list.includes(empType);
}
