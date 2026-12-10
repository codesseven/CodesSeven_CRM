import { prisma } from '../config/prisma';

export type EntityIdType =
  | 'EMPLOYEE'
  | 'LEAD'
  | 'CLIENT'
  | 'PROPOSAL'
  | 'QUOTATION'
  | 'INVOICE'
  | 'PROJECT'
  | 'PAYMENT'
  | 'FOLLOWUP'
  | 'TASK'
  | 'ACTIVITY'
  | 'RESEARCH'
  | 'TICKET'
  | 'CREDIT_NOTE'
  | 'DEBIT_NOTE'
  | 'REMINDER'
  | 'RECURRING_INVOICE'
  | 'HR_DOCUMENT';

interface IdRule {
  prefix: string;
  hasYear: boolean;
  padding: number;
}

const ID_CONFIG: Record<EntityIdType, IdRule> = {
  EMPLOYEE: { prefix: 'CS-EMP', hasYear: false, padding: 6 },
  LEAD: { prefix: 'CS-LD', hasYear: true, padding: 6 },
  CLIENT: { prefix: 'CS-CL', hasYear: false, padding: 6 },
  PROPOSAL: { prefix: 'CS-PRO', hasYear: true, padding: 6 },
  QUOTATION: { prefix: 'CS-QUO', hasYear: true, padding: 6 },
  INVOICE: { prefix: 'CS-INV', hasYear: true, padding: 6 },
  PROJECT: { prefix: 'CS-PRJ', hasYear: false, padding: 6 },
  PAYMENT: { prefix: 'CS-PAY', hasYear: true, padding: 6 },
  FOLLOWUP: { prefix: 'CS-FUP', hasYear: false, padding: 6 },
  TASK: { prefix: 'CS-TSK', hasYear: false, padding: 6 },
  ACTIVITY: { prefix: 'CS-ACT', hasYear: false, padding: 6 },
  RESEARCH: { prefix: 'CS-RES', hasYear: false, padding: 6 },
  TICKET: { prefix: 'CS-TCK', hasYear: false, padding: 6 },
  CREDIT_NOTE: { prefix: 'CS-CN', hasYear: true, padding: 6 },
  DEBIT_NOTE: { prefix: 'CS-DN', hasYear: true, padding: 6 },
  REMINDER: { prefix: 'CS-REM', hasYear: true, padding: 6 },
  RECURRING_INVOICE: { prefix: 'CS-REC', hasYear: true, padding: 6 },
  HR_DOCUMENT: { prefix: 'CS-HRD', hasYear: true, padding: 6 },
};

/**
 * Atomic, concurrency-safe ID generator using database transaction & sequence tracker.
 * Prevents race conditions and guarantees unique, immutable business IDs.
 */
export async function generateEntityId(entityType: EntityIdType): Promise<string> {
  const config = ID_CONFIG[entityType];
  const year = config.hasYear ? new Date().getFullYear() : 0;

  return await prisma.$transaction(async (tx) => {
    // Upsert and increment atomically
    const tracker = await tx.sequenceTracker.upsert({
      where: {
        entityType_year: {
          entityType,
          year,
        },
      },
      update: {
        currentValue: { increment: 1 },
      },
      create: {
        entityType,
        prefix: config.prefix,
        year,
        currentValue: 1,
      },
    });

    const paddedNumber = String(tracker.currentValue).padStart(config.padding, '0');

    if (config.hasYear) {
      return `${config.prefix}-${year}-${paddedNumber}`;
    } else {
      return `${config.prefix}-${paddedNumber}`;
    }
  });
}
