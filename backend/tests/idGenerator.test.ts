import { generateEntityId } from '../src/services/idGeneratorService';
import { prisma } from '../src/config/prisma';

describe('Atomic ID Generator Service', () => {
  afterAll(async () => {
    await prisma.$disconnect();
  });

  test('should generate consecutive unique Lead IDs with year', async () => {
    const id1 = await generateEntityId('LEAD');
    const id2 = await generateEntityId('LEAD');

    const year = new Date().getFullYear();
    expect(id1).toMatch(new RegExp(`^CS-LD-${year}-\\d{6}$`));
    expect(id2).toMatch(new RegExp(`^CS-LD-${year}-\\d{6}$`));
    expect(id1).not.toBe(id2);
  });

  test('should generate unique Client IDs without year', async () => {
    const id1 = await generateEntityId('CLIENT');
    expect(id1).toMatch(/^CS-CL-\d{6}$/);
  });

  test('should handle concurrent generation without duplicate IDs', async () => {
    const promises = Array.from({ length: 10 }, () => generateEntityId('TASK'));
    const ids = await Promise.all(promises);

    const uniqueIds = new Set(ids);
    expect(uniqueIds.size).toBe(10);
  });
});
