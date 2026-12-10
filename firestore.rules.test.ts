import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');
const rules = fs.readFileSync(rulesPath, 'utf8');
const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8'));

test('firestore.rules enforces global default-deny safety net', () => {
  assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
});

test('firestore.rules enforces verified email on admin and writes', () => {
  assert.match(rules, /request\.auth\.token\.email_verified == true/);
  assert.doesNotMatch(rules, /allow list:\s*if isSignedIn\(\);/);
});

test('firestore.rules covers every collection in firebase-blueprint.json', () => {
  const paths = Object.keys(blueprint.firestore);
  assert.ok(paths.length >= 4);
  for (const p of paths) {
    const collectionName = p.split('/')[1];
    assert.match(rules, new RegExp(`match /${collectionName}/\\{`), `Missing match block for ${collectionName}`);
  }
});

test('Dirty Dozen guards: anti-shadow hasOnly, ID hardening, atomicity, append-only seats, terminal locks', () => {
  // 1 & 2: Strict key checks (hasAll + hasOnly) and affectedKeys().hasOnly()
  assert.match(rules, /data\.keys\(\)\.hasAll\(/);
  assert.match(rules, /data\.keys\(\)\.hasOnly\(/);
  assert.match(rules, /affectedKeys\(\)\.hasOnly\(/);
  // 6: Path ID hardening
  assert.match(rules, /function isValidId\(id\)/);
  // 7: Atomicity Guarantee on booking create
  assert.match(rules, /existsAfter\(\/databases\/\$\(database\)\/documents\/schedules\/\$\(incoming\(\)\.scheduleId\)\)/);
  // 8: Terminal state locking
  assert.match(rules, /existing\(\)\.status != 'cancelled'/);
  assert.match(rules, /existing\(\)\.status != 'settled'/);
  // 9: Strict server timestamp integrity
  assert.match(rules, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rules, /incoming\(\)\.updatedAt == request\.time/);
  // 11: Append-only seat reservation guard + bounded list sizes
  assert.match(rules, /incoming\(\)\.bookedSeats\.hasAll\(existing\(\)\.bookedSeats\)/);
  assert.match(rules, /data\.seats\.size\(\) <= 6/);
  // 12: Admin escalation locked
  assert.match(rules, /match \/admins\/\{uid\}[\s\S]*allow list, create, update, delete: if false;/);
});
