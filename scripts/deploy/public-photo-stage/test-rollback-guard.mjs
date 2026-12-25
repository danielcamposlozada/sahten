import test from 'node:test';
import assert from 'node:assert/strict';
import {verifiedRollbackTarget} from './rollback-guard.mjs';
const source='a9ffb83a-0b48-402c-a828-3021633c607e',published='bd989480-c007-4f8c-a696-5c51955391c8',newer='deadbeef-0000-0000-0000-000000000001';
test('rolls back only the actual current published deployment',()=>assert.equal(verifiedRollbackTarget(source,published,published),source));
test('never reverts another deployment',()=>assert.throws(()=>verifiedRollbackTarget(source,published,newer),/deployment ajeno/));
test('refuses if previous source is still canonical',()=>assert.throws(()=>verifiedRollbackTarget(source,published,source),/deployment ajeno/));
test('refuses missing, malformed or absent Wrangler output',()=>{for(const v of ['',undefined,'https://sahten.online'])assert.throws(()=>verifiedRollbackTarget(source,v,published),/identificar/);});
test('refuses no-op or ambiguous source/new identity',()=>assert.throws(()=>verifiedRollbackTarget(source,source,source),/no es nuevo/));
