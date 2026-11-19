import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function syncAllSequences() {
  console.log('Synchronizing Sequence Trackers with database state...');
  const currentYear = new Date().getFullYear();

  // Helper to extract highest number from string IDs
  const getMaxSeq = (items: { idStr: string | null }[], regex: RegExp): number => {
    let max = 0;
    for (const it of items) {
      if (!it.idStr) continue;
      const match = it.idStr.match(regex);
      if (match && match[1]) {
        const val = parseInt(match[1], 10);
        if (val > max) max = val;
      }
    }
    return max;
  };

  // 1. Leads (CS-LD-YYYY-XXXXXX)
  const leads = await prisma.lead.findMany({ select: { leadId: true } });
  const maxLead = getMaxSeq(leads.map(l => ({ idStr: l.leadId })), /CS-LD-\d{4}-(\d+)/);
  await prisma.sequenceTracker.upsert({
    where: { entityType_year: { entityType: 'LEAD', year: currentYear } },
    update: { currentValue: maxLead },
    create: { entityType: 'LEAD', prefix: 'CS-LD', year: currentYear, currentValue: maxLead },
  });
  console.log(`Leads sync: ${maxLead}`);

  // 2. Clients (CS-CL-XXXXXX)
  const clients = await prisma.client.findMany({ select: { clientId: true } });
  const maxClient = getMaxSeq(clients.map(c => ({ idStr: c.clientId })), /CS-CL-(\d+)/);
  await prisma.sequenceTracker.upsert({
    where: { entityType_year: { entityType: 'CLIENT', year: 0 } },
    update: { currentValue: maxClient },
    create: { entityType: 'CLIENT', prefix: 'CS-CL', year: 0, currentValue: maxClient },
  });
  console.log(`Clients sync: ${maxClient}`);

  // 3. Quotations (CS-QUO-YYYY-XXXXXX)
  const quotes = await prisma.quotation.findMany({ select: { quotationId: true } });
  const maxQuote = getMaxSeq(quotes.map(q => ({ idStr: q.quotationId })), /CS-QUO-\d{4}-(\d+)/);
  await prisma.sequenceTracker.upsert({
    where: { entityType_year: { entityType: 'QUOTATION', year: currentYear } },
    update: { currentValue: maxQuote },
    create: { entityType: 'QUOTATION', prefix: 'CS-QUO', year: currentYear, currentValue: maxQuote },
  });
  console.log(`Quotations sync: ${maxQuote}`);

  // 4. Invoices (CS-INV-YYYY-XXXXXX)
  const invoices = await prisma.invoice.findMany({ select: { invoiceId: true } });
  const maxInv = getMaxSeq(invoices.map(i => ({ idStr: i.invoiceId })), /CS-INV-\d{4}-(\d+)/);
  await prisma.sequenceTracker.upsert({
    where: { entityType_year: { entityType: 'INVOICE', year: currentYear } },
    update: { currentValue: maxInv },
    create: { entityType: 'INVOICE', prefix: 'CS-INV', year: currentYear, currentValue: maxInv },
  });
  console.log(`Invoices sync: ${maxInv}`);

  // 5. Payments (CS-PAY-YYYY-XXXXXX)
  const payments = await prisma.payment.findMany({ select: { paymentId: true } });
  const maxPay = getMaxSeq(payments.map(p => ({ idStr: p.paymentId })), /CS-PAY-\d{4}-(\d+)/);
  await prisma.sequenceTracker.upsert({
    where: { entityType_year: { entityType: 'PAYMENT', year: currentYear } },
    update: { currentValue: maxPay },
    create: { entityType: 'PAYMENT', prefix: 'CS-PAY', year: currentYear, currentValue: maxPay },
  });
  console.log(`Payments sync: ${maxPay}`);

  // 6. Proposals (CS-PRO-YYYY-XXXXXX)
  const proposals = await prisma.proposal.findMany({ select: { proposalId: true } });
  const maxProp = getMaxSeq(proposals.map(p => ({ idStr: p.proposalId })), /CS-PRO-\d{4}-(\d+)/);
  await prisma.sequenceTracker.upsert({
    where: { entityType_year: { entityType: 'PROPOSAL', year: currentYear } },
    update: { currentValue: maxProp },
    create: { entityType: 'PROPOSAL', prefix: 'CS-PRO', year: currentYear, currentValue: maxProp },
  });
  console.log(`Proposals sync: ${maxProp}`);

  // 7. Projects (CS-PRJ-XXXXXX)
  const projects = await prisma.project.findMany({ select: { projectId: true } });
  const maxPrj = getMaxSeq(projects.map(p => ({ idStr: p.projectId })), /CS-PRJ-(\d+)/);
  await prisma.sequenceTracker.upsert({
    where: { entityType_year: { entityType: 'PROJECT', year: 0 } },
    update: { currentValue: maxPrj },
    create: { entityType: 'PROJECT', prefix: 'CS-PRJ', year: 0, currentValue: maxPrj },
  });
  console.log(`Projects sync: ${maxPrj}`);

  // 8. Follow-ups (CS-FUP-XXXXXX)
  const followups = await prisma.followUp.findMany({ select: { followupId: true } });
  const maxFup = getMaxSeq(followups.map(f => ({ idStr: f.followupId })), /CS-FUP-(\d+)/);
  await prisma.sequenceTracker.upsert({
    where: { entityType_year: { entityType: 'FOLLOWUP', year: 0 } },
    update: { currentValue: maxFup },
    create: { entityType: 'FOLLOWUP', prefix: 'CS-FUP', year: 0, currentValue: maxFup },
  });
  console.log(`Follow-ups sync: ${maxFup}`);

  // 9. Tasks (CS-TSK-XXXXXX)
  const tasks = await prisma.task.findMany({ select: { taskId: true } });
  const maxTask = getMaxSeq(tasks.map(t => ({ idStr: t.taskId })), /CS-TSK-(\d+)/);
  await prisma.sequenceTracker.upsert({
    where: { entityType_year: { entityType: 'TASK', year: 0 } },
    update: { currentValue: maxTask },
    create: { entityType: 'TASK', prefix: 'CS-TSK', year: 0, currentValue: maxTask },
  });
  console.log(`Tasks sync: ${maxTask}`);

  // 10. Activities (CS-ACT-XXXXXX)
  const activities = await prisma.activity.findMany({ select: { activityId: true } });
  const maxAct = getMaxSeq(activities.map(a => ({ idStr: a.activityId })), /CS-ACT-(\d+)/);
  await prisma.sequenceTracker.upsert({
    where: { entityType_year: { entityType: 'ACTIVITY', year: 0 } },
    update: { currentValue: maxAct },
    create: { entityType: 'ACTIVITY', prefix: 'CS-ACT', year: 0, currentValue: maxAct },
  });
  console.log(`Activities sync: ${maxAct}`);

  // 11. Employees (CS-EMP-XXXXXX)
  const users = await prisma.user.findMany({ select: { employeeId: true } });
  const maxEmp = getMaxSeq(users.map(u => ({ idStr: u.employeeId })), /CS-EMP-(\d+)/);
  await prisma.sequenceTracker.upsert({
    where: { entityType_year: { entityType: 'EMPLOYEE', year: 0 } },
    update: { currentValue: maxEmp },
    create: { entityType: 'EMPLOYEE', prefix: 'CS-EMP', year: 0, currentValue: maxEmp },
  });
  console.log(`Employees sync: ${maxEmp}`);

  console.log('✅ ALL SEQUENCE TRACKERS SYNCHRONIZED!');
}

syncAllSequences()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
