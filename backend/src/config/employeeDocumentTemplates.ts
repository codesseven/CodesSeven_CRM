export interface ExtraFieldDefinition {
  key: string;
  label: string;
  type: 'text' | 'date' | 'number' | 'textarea';
  placeholder?: string;
  defaultValue?: string;
  required?: boolean;
  /** If true, hide this extra field automatically when employee profile already supplies a value */
  profileFieldKey?: string;
}

export interface SystemDocumentTemplateDef {
  templateKey: string;
  name: string;
  category: 'IDENTITY' | 'ONBOARDING' | 'INTERNSHIP' | 'EXIT_EXPERIENCE' | 'COMPENSATION' | 'COMPLIANCE';
  description: string;
  subjectLine: string;
  bodyTemplate: string;
  termsTemplate: string;
  pageFormat: 'A4' | 'CR80';
  requiresApproval: boolean;
  applicableTypes: string[];
  extraFields: ExtraFieldDefinition[];
  displayOrder: number;
}

export const SYSTEM_DOCUMENT_TEMPLATES: SystemDocumentTemplateDef[] = [
  {
    templateKey: 'ID_CARD',
    name: 'Employee ID Card',
    category: 'IDENTITY',
    description: 'CR80 standard (85.60 × 53.98 mm) Front & Back employee identity card with photo, QR verification code, and company branding.',
    subjectLine: 'Official Employee Identity Card — {{employee_name}} ({{employee_id}})',
    bodyTemplate:
      'Identity Card for {{employee_name}} ({{employee_id}}), {{designation}} in {{department}}. Joined on {{joining_date}}. Work Location: {{work_location}}. Blood Group: {{blood_group}}.',
    termsTemplate:
      'This card is the property of {{company_name}}. If found, please return to {{company_address}} or contact {{company_phone}}.',
    pageFormat: 'CR80',
    requiresApproval: false,
    applicableTypes: ['ALL'],
    extraFields: [
      { key: 'bloodGroup', label: 'Blood Group', type: 'text', placeholder: 'e.g. O+ / B+', profileFieldKey: 'bloodGroup' },
    ],
    displayOrder: 1,
  },
  {
    templateKey: 'OFFER_LETTER',
    name: 'Offer Letter',
    category: 'ONBOARDING',
    description: 'Formal employment offer letter with CTC/salary, joining date, reporting manager, work location, and acceptance block.',
    subjectLine: 'Offer of Employment — {{designation}} ({{offer_ref}})',
    bodyTemplate: `Dear {{employee_name}},

Following our recent discussions, we are pleased to offer you the position of {{designation}} in the {{department}} department at {{company_name}}.

Employment Offer Summary:
• Reference Number: {{offer_ref}}
• Employee ID: {{employee_id}}
• Position / Designation: {{designation}}
• Department: {{department}}
• Employment Type: {{employment_type}}
• Date of Joining: {{joining_date}}
• Reporting Manager: {{reporting_manager}}
• Work Location: {{work_location}}
• Compensation: {{salary}} (Annual CTC: {{annual_ctc}})

We are excited to welcome you to {{company_name}} and look forward to your contributions toward building scalable engineering and business excellence.`,
    termsTemplate: `1. This offer is contingent upon successful verification of educational and employment credentials.
2. You will initially serve a probation period of {{probation_period}} from your date of joining.
3. Detailed employment policies, confidentiality obligations, and code of conduct apply from your joining date.
4. Please sign and return a copy of this letter to confirm your acceptance.`,
    pageFormat: 'A4',
    requiresApproval: true,
    applicableTypes: ['FULL_TIME', 'PART_TIME', 'CONTRACT'],
    extraFields: [],
    displayOrder: 2,
  },
  {
    templateKey: 'APPOINTMENT_LETTER',
    name: 'Appointment Letter',
    category: 'ONBOARDING',
    description: 'Comprehensive formal appointment letter detailing employment terms, probation period, compensation, and reporting line.',
    subjectLine: 'Letter of Appointment — {{employee_name}} ({{employee_id}})',
    bodyTemplate: `Dear {{employee_name}},

We are delighted to confirm your formal appointment as {{designation}} in the {{department}} department at {{company_name}}, effective from {{joining_date}}.

Appointment Details:
• Employee Name: {{employee_name}}
• Employee ID: {{employee_id}}
• Address: {{current_address}}
• Designation: {{designation}}
• Department: {{department}}
• Employment Type: {{employment_type}}
• Probation Period: {{probation_period}}
• Work Location: {{work_location}}
• Reporting Manager: {{reporting_manager}}
• Emoluments / Monthly Salary: {{salary}} (Annual CTC: {{annual_ctc}})

You are expected to perform your duties diligently and uphold the highest standards of professional integrity.`,
    termsTemplate: `1. Probation & Confirmation: Your initial probation period is {{probation_period}}, upon successful completion of which your appointment will be confirmed in writing.
2. Working Hours & Leave: Governed by {{company_name}} HR policy in force at {{work_location}}.
3. Confidentiality & IP: All work product, source code, designs, and client data created during employment remain the sole intellectual property of {{company_name}}.
4. Notice Period: Post confirmation, separation requires prior written notice as per company policy.`,
    pageFormat: 'A4',
    requiresApproval: true,
    applicableTypes: ['FULL_TIME', 'PART_TIME', 'CONTRACT'],
    extraFields: [],
    displayOrder: 3,
  },
  {
    templateKey: 'INTERNSHIP_OFFER_LETTER',
    name: 'Internship Offer Letter',
    category: 'INTERNSHIP',
    description: 'Official internship offer letter with role, duration, start/end dates, stipend, and reporting mentor.',
    subjectLine: 'Internship Offer Letter — {{designation}} ({{employee_id}})',
    bodyTemplate: `Dear {{employee_name}},

We are pleased to offer you an internship opportunity at {{company_name}} as {{designation}} in the {{department}} department.

Internship Details:
• Intern Name: {{employee_name}}
• Intern / Employee ID: {{employee_id}}
• Internship Role: {{designation}}
• Department: {{department}}
• Start Date: {{joining_date}}
• End Date: {{internship_end_date}}
• Internship Duration: {{internship_duration}}
• Monthly Stipend: {{salary}}
• Reporting Manager / Mentor: {{reporting_manager}}
• Work Location: {{work_location}}

We look forward to mentoring you and providing hands-on experience on production projects at {{company_name}}.`,
    termsTemplate: `1. This internship is strictly for training and project learning for {{internship_duration}}.
2. Regular attendance, milestone adherence, and code/work quality standards must be maintained.
3. All code, documentation, and deliverables developed during the internship remain the proprietary property of {{company_name}}.
4. Successful completion will entitle you to an official Internship Completion Certificate.`,
    pageFormat: 'A4',
    requiresApproval: true,
    applicableTypes: ['INTERN'],
    extraFields: [
      { key: 'internshipDuration', label: 'Internship Duration', type: 'text', placeholder: 'e.g. 6 Months', profileFieldKey: 'internshipDuration' },
      { key: 'internshipEndDate', label: 'Internship End Date', type: 'date', profileFieldKey: 'internshipEndDate' },
    ],
    displayOrder: 4,
  },
  {
    templateKey: 'INTERNSHIP_COMPLETION_CERT',
    name: 'Internship Completion Certificate',
    category: 'INTERNSHIP',
    description: 'Official internship completion certificate summarizing role, duration, dates, and performance remarks.',
    subjectLine: 'CERTIFICATE OF INTERNSHIP COMPLETION',
    bodyTemplate: `TO WHOMSOEVER IT MAY CONCERN

This is to certify that {{employee_name}} (ID: {{employee_id}}) has successfully completed an internship at {{company_name}} as {{designation}} in the {{department}} department.

Internship Summary:
• Intern Name: {{employee_name}}
• Role: {{designation}}
• Department: {{department}}
• Internship Duration: {{internship_duration}}
• Start Date: {{joining_date}}
• Completion Date: {{internship_end_date}}

Performance Remarks:
{{performance_remarks}}

We wish {{employee_name}} every success in their future academic and professional endeavors.`,
    termsTemplate: `Issued upon verified completion of assigned internship deliverables and handover at {{company_name}}.`,
    pageFormat: 'A4',
    requiresApproval: true,
    applicableTypes: ['INTERN'],
    extraFields: [
      { key: 'internshipDuration', label: 'Internship Duration', type: 'text', placeholder: 'e.g. 6 Months', profileFieldKey: 'internshipDuration' },
      { key: 'internshipEndDate', label: 'Completion Date', type: 'date', profileFieldKey: 'internshipEndDate' },
      {
        key: 'performanceRemarks',
        label: 'Performance Remarks (Optional)',
        type: 'textarea',
        defaultValue: 'During the internship tenure, the candidate demonstrated strong technical aptitude, punctuality, and collaborative problem-solving skills.',
      },
    ],
    displayOrder: 5,
  },
  {
    templateKey: 'EXPERIENCE_LETTER',
    name: 'Experience Letter',
    category: 'EXIT_EXPERIENCE',
    description: 'Official service & experience certificate verifying tenure, designation, department, and conduct.',
    subjectLine: 'EXPERIENCE & SERVICE CERTIFICATE',
    bodyTemplate: `TO WHOMSOEVER IT MAY CONCERN

This is to certify that {{employee_name}} (Employee ID: {{employee_id}}) was employed with {{company_name}} from {{joining_date}} to {{last_working_date}}.

Employment Record:
• Employee Name: {{employee_name}}
• Employee ID: {{employee_id}}
• Last Held Designation: {{designation}}
• Department: {{department}}
• Date of Joining: {{joining_date}}
• Last Working Date: {{last_working_date}}
• Total Employment Duration: {{employment_duration}}

During their tenure with {{company_name}}, {{employee_name}} exhibited professionalism, dedication, and strong technical/operational competence. Their conduct and performance were found to be commendable.

We wish {{employee_name}} continued growth and success in all future endeavors.`,
    termsTemplate: `This certificate is issued at the request of the employee based on verified HR records of {{company_name}}.`,
    pageFormat: 'A4',
    requiresApproval: true,
    applicableTypes: ['FULL_TIME', 'PART_TIME', 'CONTRACT'],
    extraFields: [
      { key: 'lastWorkingDate', label: 'Last Working Date', type: 'date', profileFieldKey: 'lastWorkingDate' },
    ],
    displayOrder: 6,
  },
  {
    templateKey: 'RELIEVING_LETTER',
    name: 'Relieving Letter',
    category: 'EXIT_EXPERIENCE',
    description: 'Official relieving letter confirming last working day, clearance, and complete handover of responsibilities.',
    subjectLine: 'RELIEVING LETTER — {{employee_name}} ({{employee_id}})',
    bodyTemplate: `Dear {{employee_name}},

With reference to your resignation and subsequent clearance formalities, we confirm that you have been relieved from your duties at {{company_name}} effective close of business on {{relieving_date}}.

Relieving Summary:
• Employee Name: {{employee_name}}
• Employee ID: {{employee_id}}
• Designation: {{designation}}
• Department: {{department}}
• Date of Joining: {{joining_date}}
• Relieving Date: {{relieving_date}}

Handover & Clearance Confirmation:
{{handover_notes}}

We confirm that all company assets, access credentials, and project responsibilities have been duly handed over and cleared. We thank you for your service and wish you the very best ahead.`,
    termsTemplate: `Post-employment confidentiality and non-disclosure obligations continue to remain in effect as agreed during employment.`,
    pageFormat: 'A4',
    requiresApproval: true,
    applicableTypes: ['FULL_TIME', 'PART_TIME', 'CONTRACT'],
    extraFields: [
      { key: 'relievingDate', label: 'Relieving Date', type: 'date', profileFieldKey: 'relievingDate' },
      {
        key: 'handoverNotes',
        label: 'Handover Confirmation Notes',
        type: 'textarea',
        defaultValue: 'All assigned project deliverables, repositories, documentation, and company IT assets have been handed over satisfactorily to the reporting manager.',
      },
    ],
    displayOrder: 7,
  },
  {
    templateKey: 'SALARY_CERTIFICATE',
    name: 'Salary Certificate',
    category: 'COMPENSATION',
    description: 'Official salary & remuneration certificate for banking, visa, or institutional verification.',
    subjectLine: 'SALARY CERTIFICATE — {{employee_name}} ({{employee_id}})',
    bodyTemplate: `TO WHOMSOEVER IT MAY CONCERN

This is to certify that {{employee_name}} (Employee ID: {{employee_id}}) is a bonafide employee of {{company_name}}, working as {{designation}} in the {{department}} department since {{joining_date}}.

Compensation Breakdown:
• Employee Name: {{employee_name}}
• Employee ID: {{employee_id}}
• Designation: {{designation}}
• Employment Type: {{employment_type}}
• Gross Monthly Salary: {{salary}}
• Annual CTC: {{annual_ctc}}
• Work Location: {{work_location}}

This certificate is issued upon the employee's request for official verification purposes without any liability on the company.`,
    termsTemplate: `Issued strictly for verification purposes based on current payroll records at {{company_name}}.`,
    pageFormat: 'A4',
    requiresApproval: true,
    applicableTypes: ['FULL_TIME', 'PART_TIME', 'CONTRACT'],
    extraFields: [],
    displayOrder: 8,
  },
  {
    templateKey: 'MONTHLY_SALARY_SLIP',
    name: 'Monthly Salary Slip',
    category: 'COMPENSATION',
    description: 'Structured monthly payslip detailing earnings, deductions, net payable salary, and bank/location metadata.',
    subjectLine: 'PAYSLIP FOR {{salary_month}} — {{employee_name}} ({{employee_id}})',
    bodyTemplate: `MONTHLY PAYSLIP — {{salary_month}}

Employee Details:
• Employee Name: {{employee_name}}
• Employee ID: {{employee_id}}
• Designation: {{designation}}
• Department: {{department}}
• Date of Joining: {{joining_date}}
• Work Location: {{work_location}}
• Pay Period: {{salary_month}}

Earnings & Compensation Summary:
• Basic & Fixed Pay: {{basic_pay}}
• HRA & Allowances: {{allowances_pay}}
• Gross Monthly Salary: {{salary}}
• Standard Deductions (PF / PT / TDS): {{deductions_amount}}
• Net Payable Amount: {{net_salary}}

Note: This is an official system-generated payroll statement from {{company_name}}.`,
    termsTemplate: `Any discrepancy in payroll figures should be reported to Finance & HR within 7 days of issuance.`,
    pageFormat: 'A4',
    requiresApproval: true,
    applicableTypes: ['ALL'],
    extraFields: [
      { key: 'salaryMonth', label: 'Salary Month / Period', type: 'text', placeholder: 'e.g. December 2026' },
      { key: 'deductionsAmount', label: 'Deductions (INR)', type: 'number', defaultValue: '0' },
    ],
    displayOrder: 9,
  },
  {
    templateKey: 'INCREMENT_LETTER',
    name: 'Increment Letter',
    category: 'COMPENSATION',
    description: 'Annual or performance-based compensation revision & increment letter.',
    subjectLine: 'SALARY REVISION & INCREMENT LETTER — {{employee_name}}',
    bodyTemplate: `Dear {{employee_name}},

In recognition of your valuable contributions and consistent performance at {{company_name}}, management is pleased to revise your compensation effective from {{effective_date}}.

Compensation Revision Summary:
• Employee Name: {{employee_name}}
• Employee ID: {{employee_id}}
• Designation: {{designation}}
• Department: {{department}}
• Previous Monthly Salary: {{salary}}
• Revised Monthly Salary: {{new_salary}}
• Effective Date: {{effective_date}}

We appreciate your dedication and look forward to your continued leadership and excellence.`,
    termsTemplate: `All other terms and conditions of your original appointment letter remain unchanged. Compensation details are strictly confidential.`,
    pageFormat: 'A4',
    requiresApproval: true,
    applicableTypes: ['FULL_TIME', 'PART_TIME'],
    extraFields: [
      { key: 'newSalary', label: 'Revised Monthly Salary (INR)', type: 'number', placeholder: 'e.g. 55000' },
      { key: 'effectiveDate', label: 'Effective Date', type: 'date' },
    ],
    displayOrder: 10,
  },
  {
    templateKey: 'PROMOTION_LETTER',
    name: 'Promotion Letter',
    category: 'COMPENSATION',
    description: 'Official role elevation & promotion letter with new designation, effective date, and revised pay.',
    subjectLine: 'LETTER OF PROMOTION — {{employee_name}} ({{employee_id}})',
    bodyTemplate: `Dear {{employee_name}},

We are thrilled to congratulate you on your promotion at {{company_name}}, recognizing your exemplary performance, ownership, and impact in the {{department}} department.

Promotion Details:
• Employee Name: {{employee_name}}
• Employee ID: {{employee_id}}
• Previous Designation: {{designation}}
• New Designation: {{new_designation}}
• Department: {{department}}
• Revised Compensation: {{new_salary}}
• Effective Date: {{effective_date}}
• Reporting Manager: {{reporting_manager}}

We are confident that you will excel in your expanded responsibilities and help drive our continued success.`,
    termsTemplate: `Your continuity of service and existing employment benefits remain intact.`,
    pageFormat: 'A4',
    requiresApproval: true,
    applicableTypes: ['FULL_TIME', 'PART_TIME'],
    extraFields: [
      { key: 'newDesignation', label: 'New Designation', type: 'text', placeholder: 'e.g. Senior Software Engineer' },
      { key: 'newSalary', label: 'Revised Monthly Salary (INR, optional)', type: 'number' },
      { key: 'effectiveDate', label: 'Effective Date', type: 'date' },
    ],
    displayOrder: 11,
  },
  {
    templateKey: 'NOC_LETTER',
    name: 'NOC Letter',
    category: 'COMPLIANCE',
    description: 'No Objection Certificate (NOC) for visa travel, higher education, passport, or external verification.',
    subjectLine: 'NO OBJECTION CERTIFICATE (NOC) — {{employee_name}}',
    bodyTemplate: `TO WHOMSOEVER IT MAY CONCERN

This is to confirm that {{company_name}} has no objection to {{employee_name}} (Employee ID: {{employee_id}}), currently employed as {{designation}} in our {{department}} department since {{joining_date}}, for the stated purpose below:

Purpose of NOC:
{{noc_purpose}}

{{employee_name}} is a permanent/active team member at our {{work_location}} office, and we confirm their ongoing employment status with {{company_name}}.`,
    termsTemplate: `This No Objection Certificate is issued solely for the stated purpose and does not alter existing employment obligations.`,
    pageFormat: 'A4',
    requiresApproval: true,
    applicableTypes: ['ALL'],
    extraFields: [
      {
        key: 'nocPurpose',
        label: 'Purpose of NOC',
        type: 'textarea',
        defaultValue: 'International travel / visa application / academic examination as requested by the employee.',
      },
    ],
    displayOrder: 12,
  },
  {
    templateKey: 'APPRECIATION_CERTIFICATE',
    name: 'Appreciation Certificate',
    category: 'COMPLIANCE',
    description: 'Certificate of recognition and appreciation for outstanding delivery and team contribution.',
    subjectLine: 'CERTIFICATE OF APPRECIATION',
    bodyTemplate: `PROUDLY PRESENTED TO

{{employee_name}}
({{employee_id}} • {{designation}}, {{department}})

In recognition of exceptional dedication, technical excellence, and outstanding contribution at {{company_name}}.

Citation:
{{appreciation_reason}}

Awarded on {{issue_date}} at {{work_location}}.`,
    termsTemplate: `Presented with gratitude by the leadership team of {{company_name}}.`,
    pageFormat: 'A4',
    requiresApproval: true,
    applicableTypes: ['ALL'],
    extraFields: [
      {
        key: 'appreciationReason',
        label: 'Appreciation Citation / Achievement',
        type: 'textarea',
        defaultValue: 'Demonstrating exemplary ownership, high-quality execution, and commitment to client and team success.',
      },
    ],
    displayOrder: 13,
  },
  {
    templateKey: 'EMPLOYMENT_VERIFICATION_LETTER',
    name: 'Employment Verification Letter',
    category: 'COMPLIANCE',
    description: 'Official verification of current employment, tenure, designation, and work location.',
    subjectLine: 'EMPLOYMENT VERIFICATION LETTER — {{employee_name}}',
    bodyTemplate: `TO WHOMSOEVER IT MAY CONCERN

This letter serves as official confirmation that {{employee_name}} is currently employed with {{company_name}}.

Verified Employment Particulars:
• Full Name: {{employee_name}}
• Employee ID: {{employee_id}}
• Designation: {{designation}}
• Department: {{department}}
• Employment Type: {{employment_type}}
• Date of Joining: {{joining_date}}
• Work Location: {{work_location}}
• Reporting Manager: {{reporting_manager}}

For further verification, please contact HR at {{company_email_official}} or {{company_phone}}.`,
    termsTemplate: `Issued upon employee request based on live HR records maintained by {{company_name}}.`,
    pageFormat: 'A4',
    requiresApproval: true,
    applicableTypes: ['FULL_TIME', 'PART_TIME', 'CONTRACT'],
    extraFields: [],
    displayOrder: 14,
  },
  {
    templateKey: 'INTERNSHIP_EXTENSION_LETTER',
    name: 'Internship Extension Letter',
    category: 'INTERNSHIP',
    description: 'Official letter extending an active internship tenure with updated end date and stipend terms.',
    subjectLine: 'INTERNSHIP EXTENSION LETTER — {{employee_name}} ({{employee_id}})',
    bodyTemplate: `Dear {{employee_name}},

Further to your Internship Offer Letter and satisfactory progress in the {{department}} department at {{company_name}}, we are pleased to extend your internship tenure.

Extension Particulars:
• Intern Name: {{employee_name}}
• Intern ID: {{employee_id}}
• Role: {{designation}}
• Original Start Date: {{joining_date}}
• Extended End Date: {{extension_end_date}}
• Extension Duration: {{extension_duration}}
• Monthly Stipend: {{salary}}
• Reporting Manager: {{reporting_manager}}

All other terms, mentorship guidelines, and confidentiality obligations remain in full effect during the extended period.`,
    termsTemplate: `Please acknowledge receipt of this extension letter. Continuation remains subject to satisfactory project performance.`,
    pageFormat: 'A4',
    requiresApproval: true,
    applicableTypes: ['INTERN'],
    extraFields: [
      { key: 'extensionDuration', label: 'Extension Duration', type: 'text', placeholder: 'e.g. 3 Months' },
      { key: 'extensionEndDate', label: 'New End Date', type: 'date' },
    ],
    displayOrder: 15,
  },
  {
    templateKey: 'CONFIDENTIALITY_AGREEMENT',
    name: 'Confidentiality Agreement (NDA)',
    category: 'COMPLIANCE',
    description: 'Employee & Intern Non-Disclosure and Intellectual Property Confidentiality Agreement.',
    subjectLine: 'CONFIDENTIALITY & NON-DISCLOSURE AGREEMENT — {{employee_name}}',
    bodyTemplate: `This Confidentiality and Non-Disclosure Agreement ("Agreement") is entered into on {{issue_date}} between {{company_name}}, having its principal office at {{company_address}}, and {{employee_name}} (Employee ID: {{employee_id}}), residing at {{current_address}}, serving as {{designation}} in the {{department}} department.

1. Confidential Information: Includes all proprietary software, source code, client databases, financial records, pricing models, trade secrets, and internal strategies of {{company_name}}.
2. Non-Disclosure Obligation: {{employee_name}} agrees to hold all Confidential Information in strict confidence both during and after engagement with {{company_name}}.
3. Intellectual Property: All inventions, code, designs, and deliverables authored during employment/internship belong exclusively to {{company_name}}.
4. Return of Materials: Upon separation or request, all company documents, devices, and digital assets shall be returned immediately.`,
    termsTemplate: `Governed by the laws of India. Jurisdiction: Pune, Maharashtra. Executed by {{employee_name}} and {{authorized_signatory}} on behalf of {{company_name}}.`,
    pageFormat: 'A4',
    requiresApproval: true,
    applicableTypes: ['ALL'],
    extraFields: [],
    displayOrder: 16,
  },
];

export const SYSTEM_TEMPLATE_MAP = new Map<string, SystemDocumentTemplateDef>(
  SYSTEM_DOCUMENT_TEMPLATES.map((t) => [t.templateKey, t])
);
