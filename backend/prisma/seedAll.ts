import { execSync } from 'child_process';
import path from 'path';

console.log('====================================================');
console.log('CodesSeven Technologies — Master Database Seed');
console.log('Seeding Real Clients, Leads, Projects, Quotes, Invoices & Teams...');
console.log('====================================================');

try {
  console.log('\n[1/3] Executing seedRealData.ts...');
  execSync('npx ts-node prisma/seedRealData.ts', { stdio: 'inherit', cwd: path.resolve(__dirname, '..') });

  console.log('\n[2/3] Executing seedRemainingModules.ts...');
  execSync('npx ts-node prisma/seedRemainingModules.ts', { stdio: 'inherit', cwd: path.resolve(__dirname, '..') });

  console.log('\n[3/3] Synchronizing Atomic ID Sequences...');
  execSync('npx ts-node prisma/syncSequences.ts', { stdio: 'inherit', cwd: path.resolve(__dirname, '..') });

  console.log('\n====================================================');
  console.log('✅ Master Database Seed Completed Successfully!');
  console.log('====================================================');
} catch (error) {
  console.error('❌ Error during master seed execution:', error);
  process.exit(1);
}
