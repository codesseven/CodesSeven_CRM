import dotenv from 'dotenv';
dotenv.config();

import request from 'supertest';
import app from '../server';
import { prisma } from '../config/prisma';
import { AuthService } from '../services/authService';
import { Role } from '@prisma/client';

async function runTests() {
  console.log('\n======================================================');
  console.log('🧪 CodesSeven CRM — Role-Based Task Security Test Suite');
  console.log('======================================================\n');

  // 1. Fetch Super Admin, Employee A and Employee B
  const superAdmin = await prisma.user.findFirst({ where: { role: Role.SUPER_ADMIN } });
  const employeeA = await prisma.user.findFirst({ where: { email: 'employee@codesseven.com' } });
  const employeeB = await prisma.user.findFirst({ where: { email: 'vikram.joshi@codesseven.com' } });

  if (!superAdmin || !employeeA || !employeeB) {
    throw new Error('Required test users not found in database');
  }

  const superAdminToken = AuthService.generateAccessToken({
    userId: superAdmin.id,
    email: superAdmin.email,
    role: superAdmin.role,
    name: superAdmin.name,
    employeeId: superAdmin.employeeId,
  });

  const employeeAToken = AuthService.generateAccessToken({
    userId: employeeA.id,
    email: employeeA.email,
    role: employeeA.role,
    name: employeeA.name,
    employeeId: employeeA.employeeId,
  });

  const employeeBToken = AuthService.generateAccessToken({
    userId: employeeB.id,
    email: employeeB.email,
    role: employeeB.role,
    name: employeeB.name,
    employeeId: employeeB.employeeId,
  });

  console.log(`👤 Super Admin : ${superAdmin.name} (${superAdmin.email})`);
  console.log(`👤 Employee A   : ${employeeA.name} (${employeeA.email})`);
  console.log(`👤 Employee B   : ${employeeB.name} (${employeeB.email})\n`);

  let taskAId = '';
  let taskBId = '';

  // ─────────────────────────────────────────────────────────────
  // TEST 1: Super Admin creates Task A and assigns to Employee A
  // ─────────────────────────────────────────────────────────────
  console.log('▶ [TEST 1] Super Admin creates Task A assigned to Employee A...');
  const resCreateA = await request(app)
    .post('/api/tasks')
    .set('Authorization', `Bearer ${superAdminToken}`)
    .send({
      title: 'Verify Payment Gateway Integration for Enterprise Portal',
      description: 'Run end-to-end sandbox tests with Razorpay webhook verification',
      priority: 'HIGH',
      assignedToId: employeeA.id,
      dueDate: new Date(Date.now() + 86400000).toISOString(),
    });

  if (resCreateA.status !== 201 || !resCreateA.body.data?.id) {
    throw new Error(`Test 1 Failed: ${JSON.stringify(resCreateA.body)}`);
  }
  taskAId = resCreateA.body.data.id;
  console.log(`  ✅ Task A Created: ${resCreateA.body.data.taskId} (${taskAId})`);

  // Verify Super Admin and Employee A can see Task A
  const resAdminGetA = await request(app)
    .get(`/api/tasks/${taskAId}`)
    .set('Authorization', `Bearer ${superAdminToken}`);
  const resEmpAGetA = await request(app)
    .get(`/api/tasks/${taskAId}`)
    .set('Authorization', `Bearer ${employeeAToken}`);

  if (resAdminGetA.status === 200 && resEmpAGetA.status === 200) {
    console.log('  ✅ TEST 1 PASSED: Both Super Admin and Employee A can view Task A.\n');
  } else {
    throw new Error(`Test 1 View Verification Failed: Admin=${resAdminGetA.status}, EmpA=${resEmpAGetA.status}`);
  }

  // ─────────────────────────────────────────────────────────────
  // TEST 2: Super Admin creates Task B and assigns to Employee B
  // ─────────────────────────────────────────────────────────────
  console.log('▶ [TEST 2] Super Admin creates Task B assigned to Employee B...');
  const resCreateB = await request(app)
    .post('/api/tasks')
    .set('Authorization', `Bearer ${superAdminToken}`)
    .send({
      title: 'Deploy Redis Cache Cluster on Production Kubernetes',
      description: 'Setup Redis Sentinel with automated failover and prometheus exporter',
      priority: 'URGENT',
      assignedToId: employeeB.id,
      dueDate: new Date(Date.now() + 172800000).toISOString(),
    });

  if (resCreateB.status !== 201 || !resCreateB.body.data?.id) {
    throw new Error(`Test 2 Failed: ${JSON.stringify(resCreateB.body)}`);
  }
  taskBId = resCreateB.body.data.id;
  console.log(`  ✅ Task B Created: ${resCreateB.body.data.taskId} (${taskBId})`);

  // Verify Super Admin and Employee B can see Task B
  const resAdminGetB = await request(app)
    .get(`/api/tasks/${taskBId}`)
    .set('Authorization', `Bearer ${superAdminToken}`);
  const resEmpBGetB = await request(app)
    .get(`/api/tasks/${taskBId}`)
    .set('Authorization', `Bearer ${employeeBToken}`);

  if (resAdminGetB.status === 200 && resEmpBGetB.status === 200) {
    console.log('  ✅ TEST 2 PASSED: Both Super Admin and Employee B can view Task B.\n');
  } else {
    throw new Error(`Test 2 View Verification Failed: Admin=${resAdminGetB.status}, EmpB=${resEmpBGetB.status}`);
  }

  // ─────────────────────────────────────────────────────────────
  // TEST 3: Employee A logs in -> Can see Task A but NOT Task B
  // ─────────────────────────────────────────────────────────────
  console.log('▶ [TEST 3] Employee A queries task list...');
  const resEmpAList = await request(app)
    .get('/api/tasks')
    .set('Authorization', `Bearer ${employeeAToken}`);

  const empATasks: any[] = resEmpAList.body.data || [];
  const empAHasTaskA = empATasks.some((t) => t.id === taskAId);
  const empAHasTaskB = empATasks.some((t) => t.id === taskBId);

  if (empAHasTaskA && !empAHasTaskB) {
    console.log(`  ✅ Total tasks returned to Employee A: ${empATasks.length}`);
    console.log(`  ✅ Task A found in list? ${empAHasTaskA}`);
    console.log(`  ✅ Task B found in list? ${empAHasTaskB}`);
    console.log('  ✅ TEST 3 PASSED: Employee A can see Task A but CANNOT see Task B.\n');
  } else {
    throw new Error(`Test 3 Failed: hasTaskA=${empAHasTaskA}, hasTaskB=${empAHasTaskB}`);
  }

  // ─────────────────────────────────────────────────────────────
  // TEST 4: Employee A manually changes Task B ID in API request
  // Expected: HTTP 403 Forbidden!
  // ─────────────────────────────────────────────────────────────
  console.log('▶ [TEST 4] Employee A manually tampers URL to access Task B (ID Tampering Attack)...');
  const resEmpAHackTaskB = await request(app)
    .get(`/api/tasks/${taskBId}`)
    .set('Authorization', `Bearer ${employeeAToken}`);

  console.log(`  Response Status Code: ${resEmpAHackTaskB.status}`);
  console.log(`  Response Message    : ${resEmpAHackTaskB.body.message}`);

  if (resEmpAHackTaskB.status === 403) {
    console.log('  ✅ TEST 4 PASSED: Backend returned HTTP 403 Forbidden to unauthorized employee.\n');
  } else {
    throw new Error(`Test 4 Failed: Expected 403 Forbidden, got ${resEmpAHackTaskB.status}`);
  }

  // ─────────────────────────────────────────────────────────────
  // TEST 5: Employee A tries to access all tasks through API
  // (Passing assignedToId=EmployeeB or assignedToId=ALL)
  // Expected: Only Employee A's assigned tasks returned
  // ─────────────────────────────────────────────────────────────
  console.log('▶ [TEST 5] Employee A attempts query manipulation (?assignedToId=ALL)...');
  const resEmpATamperQuery = await request(app)
    .get(`/api/tasks?assignedToId=${employeeB.id}`)
    .set('Authorization', `Bearer ${employeeAToken}`);

  const tamperedTasks: any[] = resEmpATamperQuery.body.data || [];
  const anyNonEmpATask = tamperedTasks.some((t) => t.assignedToId !== employeeA.id);

  if (!anyNonEmpATask && tamperedTasks.every((t) => t.assignedToId === employeeA.id)) {
    console.log(`  ✅ Query manipulation neutralized: All ${tamperedTasks.length} returned tasks strictly belong to Employee A`);
    console.log('  ✅ TEST 5 PASSED: Server-side query scoping successfully enforced.\n');
  } else {
    throw new Error('Test 5 Failed: Employee A received tasks assigned to someone else!');
  }

  // ─────────────────────────────────────────────────────────────
  // TEST 6: Super Admin logs in -> Can view all tasks
  // ─────────────────────────────────────────────────────────────
  console.log('▶ [TEST 6] Super Admin queries task list...');
  const resAdminList = await request(app)
    .get('/api/tasks')
    .set('Authorization', `Bearer ${superAdminToken}`);

  const adminTasks: any[] = resAdminList.body.data || [];
  const adminHasTaskA = adminTasks.some((t) => t.id === taskAId);
  const adminHasTaskB = adminTasks.some((t) => t.id === taskBId);

  if (adminHasTaskA && adminHasTaskB) {
    console.log(`  ✅ Super Admin retrieved ${adminTasks.length} total tasks.`);
    console.log(`  ✅ Task A visible? ${adminHasTaskA}`);
    console.log(`  ✅ Task B visible? ${adminHasTaskB}`);
    console.log('  ✅ TEST 6 PASSED: Super Admin has complete visibility over all employees.\n');
  } else {
    throw new Error(`Test 6 Failed: adminHasTaskA=${adminHasTaskA}, adminHasTaskB=${adminHasTaskB}`);
  }

  // ─────────────────────────────────────────────────────────────
  // TEST 7: Employee A tries to delete Task A (Authorization Check)
  // Expected: HTTP 403 Forbidden
  // ─────────────────────────────────────────────────────────────
  console.log('▶ [TEST 7] Employee A attempts to delete Task A...');
  const resEmpDelete = await request(app)
    .delete(`/api/tasks/${taskAId}`)
    .set('Authorization', `Bearer ${employeeAToken}`);

  if (resEmpDelete.status === 403) {
    console.log(`  ✅ Status ${resEmpDelete.status}: ${resEmpDelete.body.message}`);
    console.log('  ✅ TEST 7 PASSED: Employees cannot delete tasks.\n');
  } else {
    throw new Error(`Test 7 Failed: Expected 403, got ${resEmpDelete.status}`);
  }

  // ─────────────────────────────────────────────────────────────
  // TEST 8: Employee A submits Task A for Review
  // ─────────────────────────────────────────────────────────────
  console.log('▶ [TEST 8] Employee A submits Task A for Admin Review...');
  const resSubmitReview = await request(app)
    .post(`/api/tasks/${taskAId}/submit-review`)
    .set('Authorization', `Bearer ${employeeAToken}`)
    .send({
      remarks: 'Payment gateway testing completed with 100% test coverage.',
    });

  if (resSubmitReview.status === 200 && resSubmitReview.body.data?.status === 'REVIEW') {
    console.log('  ✅ TEST 8 PASSED: Task status successfully transitioned to REVIEW.\n');
  } else {
    throw new Error(`Test 8 Failed: ${JSON.stringify(resSubmitReview.body)}`);
  }

  // ─────────────────────────────────────────────────────────────
  // TEST 9: Super Admin Reviews and Approves Task A
  // ─────────────────────────────────────────────────────────────
  console.log('▶ [TEST 9] Super Admin Approves Task A...');
  const resAdminApprove = await request(app)
    .post(`/api/tasks/${taskAId}/review`)
    .set('Authorization', `Bearer ${superAdminToken}`)
    .send({
      action: 'APPROVE',
      feedback: 'Excellent work. Verified and approved.',
    });

  if (resAdminApprove.status === 200 && resAdminApprove.body.data?.status === 'COMPLETED') {
    console.log('  ✅ TEST 9 PASSED: Task status successfully transitioned to COMPLETED.\n');
  } else {
    throw new Error(`Test 9 Failed: ${JSON.stringify(resAdminApprove.body)}`);
  }

  console.log('======================================================');
  console.log('🎉 ALL 9 BACKEND ROLE-BASED SECURITY TESTS PASSED 100%');
  console.log('======================================================\n');
}

runTests()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('❌ Test suite failed:', err);
    process.exit(1);
  });
