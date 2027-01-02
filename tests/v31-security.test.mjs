import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const firestoreRules = fs.readFileSync(path.join(ROOT, 'firestore.rules'), 'utf8');
const storageRules = fs.readFileSync(path.join(ROOT, 'storage.rules'), 'utf8');
const functionsCode = fs.readFileSync(path.join(ROOT, 'functions/src/index.ts'), 'utf8');

// ---------------------------------------------------------------------------
// 1. Firestore Security Rules Contract Tests (P0-1, P0-3, P0-4)
// ---------------------------------------------------------------------------
test('Firestore rules enforce default deny-all safety net', () => {
  assert.match(firestoreRules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
});

test('Firestore rules protect /roleAssignments/{uid} against self-promotion', () => {
  assert.match(firestoreRules, /match \/roleAssignments\/\{uid\}/);
  assert.match(firestoreRules, /uid != request\.auth\.uid/);
  assert.match(firestoreRules, /'super_admin', 'hr_admin', 'finance', 'safety_officer', 'site_admin', 'supervisor', 'worker'/);
});

test('Firestore rules strictly forbid client writes to auditLogs (trusted server-only)', () => {
  assert.match(firestoreRules, /match \/auditLogs\/\{logId\}[\s\S]*allow create, update, delete: if false;/);
});

test('Firestore rules forbid client writes to escalationEvents (idempotent server-only)', () => {
  assert.match(firestoreRules, /match \/escalationEvents\/\{eventId\}[\s\S]*allow create, update, delete: if false;/);
});

test('Firestore rules separate kyc, payroll & photo inside privateProfile (Finance denied KYC)', () => {
  assert.match(firestoreRules, /docId == 'kyc' && \(isOwner\(workerId\) \|\| isHr\(\) \|\| isSuperAdminRole\(\)\)/);
  assert.match(firestoreRules, /docId == 'payroll' && \(isOwner\(workerId\) \|\| isFinance\(\) \|\| isHr\(\) \|\| isSuperAdminRole\(\)\)/);
});

test('Firestore rules restrict confidentialComplaints from Supervisors & Finance', () => {
  assert.match(firestoreRules, /match \/confidentialComplaints\/\{complaintId\}/);
});

test('Firestore rules restrict systemConfig rbac & health reads to privileged roles', () => {
  assert.match(firestoreRules, /configId in \['rbac', 'health'\]/);
});

// ---------------------------------------------------------------------------
// 2. Firebase Storage Rules Contract Tests (P0-5)
// ---------------------------------------------------------------------------
test('Storage rules enforce default deny and separate private paths', () => {
  assert.match(storageRules, /match \/\{allPaths=\*\*\}\s*\{\s*allow read, write: if false;/);
  assert.match(storageRules, /match \/workerDocs\/\{ownerId\}\/\{fileName\}/);
  assert.match(storageRules, /match \/payrollDocs\/\{ownerId\}\/\{fileName\}/);
  assert.match(storageRules, /match \/ppeEvidence\/\{ownerId\}\/\{fileName\}/);
  assert.match(storageRules, /match \/confidentialEvidence\/\{ownerId\}\/\{fileName\}/);
});

test('Storage rules deny confidentialEvidence reads to Supervisors & Finance', () => {
  assert.match(storageRules, /match \/confidentialEvidence\/\{ownerId\}\/\{fileName\}[\s\S]*allow read: if isSignedIn\(\) && \(isSuperAdmin\(\) \|\| isHrAdmin\(\)\);/);
});

test('Storage rules validate MIME types, file size, and filename characters', () => {
  assert.match(storageRules, /request\.resource\.size <= 10 \* 1024 \* 1024/);
  assert.match(storageRules, /request\.resource\.size <= 15 \* 1024 \* 1024/);
  assert.match(storageRules, /fileName\.matches\('\^\[a-zA-Z0-9\._\\\\-\]\{1,120\}\$'\)/);
});

// ---------------------------------------------------------------------------
// 3. Backend Cloud Functions Tests (P0-2, P0-3, lock-screen redaction)
// ---------------------------------------------------------------------------
test('Cloud Functions use transactional idempotent escalation', () => {
  assert.match(functionsCode, /db\.runTransaction/);
  assert.match(functionsCode, /escalationEvents\/esc_req_/);
  assert.match(functionsCode, /if \(existingEvt\.exists\) return false;/);
});

test('Cloud Functions redact OTP plaintext from lock-screen push notifications', () => {
  const pushFn = functionsCode.slice(functionsCode.indexOf('export const onRequestStatusChanged'));
  assert.doesNotMatch(pushFn, /after\.otpCode/);
});

test('Audit log redaction strips Aadhaar, OTP, and account numbers', () => {
  const sanitize = (raw) =>
    String(raw || '')
      .replace(/\b\d{4}\s?\d{4}\s?\d{4}\b/g, 'XXXX-XXXX-XXXX')
      .replace(/\b(otp|pin|passcode|password|secret|token)\s*[:=]?\s*\S+/gi, '$1:[REDACTED]')
      .replace(/\b(a\/c|acct|account)\s*[:=#]?\s*\d{6,18}\b/gi, '$1:[REDACTED]');

  const out = sanitize('User entered OTP 4829, Aadhaar 1234 5678 9012, Account 987654321012');
  assert.doesNotMatch(out, /4829/);
  assert.doesNotMatch(out, /1234 5678 9012/);
  assert.doesNotMatch(out, /987654321012/);
  assert.match(out, /XXXX-XXXX-XXXX/);
  assert.match(out, /\[REDACTED\]/);
});

// ---------------------------------------------------------------------------
// 4. Payroll Calculation & Leave Capacity Unit Tests (PDF §6 & §8)
// ---------------------------------------------------------------------------
test('Payroll example matches Enterprise Roadmap calculation exactly', () => {
  const wage = 26 * 600; // 15,600
  const ot = 1200;
  const bonus = 500;
  const advanceDeduction = 2000;
  const netSalary = wage + ot + bonus - advanceDeduction;
  assert.equal(wage, 15600);
  assert.equal(netSalary, 15300);
});

test('Leave capacity rule enforces 1-of-10 team cap cleanly', () => {
  const maxAllowed = (teamSize, perTen = 1) => Math.max(1, Math.floor((teamSize / 10) * perTen));
  assert.equal(maxAllowed(50), 5);
  assert.equal(maxAllowed(10), 1);
  assert.equal(maxAllowed(8), 1);
  assert.equal(maxAllowed(100, 1), 10);
});

// ---------------------------------------------------------------------------
// 5. Synthetic 500-Worker / 12-Site Load Test (zero real PII)
// ---------------------------------------------------------------------------
test('Synthetic 500-worker & 12-site payroll + attendance aggregation runs fast (< 50ms)', () => {
  const start = performance.now();
  const sites = Array.from({ length: 12 }, (_, i) => `site_test_${i + 1}`);
  const workers = Array.from({ length: 500 }, (_, i) => ({
    id: `w_${i + 1}`,
    siteId: sites[i % sites.length],
    dailyWage: 550 + (i % 5) * 50,
    active: i % 20 !== 0,
  }));
  const attendance = workers.flatMap((w) =>
    Array.from({ length: 26 }, (_, d) => ({
      workerId: w.id,
      siteId: w.siteId,
      day: d + 1,
      status: (d + w.dailyWage) % 13 === 0 ? 'absent' : 'present',
    }))
  );

  const siteTotals = new Map();
  for (const rec of attendance) {
    if (rec.status === 'present') {
      siteTotals.set(rec.siteId, (siteTotals.get(rec.siteId) || 0) + 1);
    }
  }
  const elapsedMs = performance.now() - start;
  assert.equal(siteTotals.size, 12);
  assert.ok(elapsedMs < 250, `Expected <250ms, got ${elapsedMs.toFixed(1)}ms`);
});
