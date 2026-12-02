/**
 * Automated Multi-Tenant SaaS Security & Isolation Test Suite (Zero Cloud Dependencies).
 * Tests:
 * 1. Offline Queue & Snapshot tenant isolation + cross-tenant expectedTenantId replay block
 * 2. /api/admin/users.ts (cross-tenant PATCH 403 + security_events, max_users quota, suspended tenant, 409 email hijack prevention)
 * 3. /api/movement.ts (SHA-256 tenant_api_keys scoping, revoked key 403, invalid key 401 + security_events, suspended tenant 403)
 * 4. /apps/super-admin/api/super-admin/* (platform_admins enforcement, audited support-access reason check, SHA-256 api-keys, atomic onboarding rollback)
 * 5. /apps/website/api/contact.ts (lead validation & website_leads capture)
 * 6. Static security scan across all 3 frontend apps (zero service secrets, zero legacy single-tenant IDs, zero window.alert/open)
 */
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import adminUsersHandler from '../api/admin/users';
import movementHandler from '../api/movement';
import saTenantsHandler from '../apps/super-admin/api/super-admin/tenants';
import saSupportAccessHandler from '../apps/super-admin/api/super-admin/support-access';
import saApiKeysHandler from '../apps/super-admin/api/super-admin/api-keys';
import websiteContactHandler from '../apps/website/api/contact';
import {
  buildTempExpense,
  enqueueOfflineAction,
  getOfflineQueue,
  loadOfflineSnapshot,
  processOfflineQueue,
  saveOfflineSnapshot,
  setOfflineStorageScope,
  StorageLike,
} from '../src/lib/offlineQueue';

class MemoryStorage implements StorageLike {
  private map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.has(key) ? this.map.get(key)! : null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

class MockRes {
  statusCode = 200;
  headers: Record<string, string> = {};
  body: any = null;
  setHeader(k: string, v: string) {
    this.headers[k.toLowerCase()] = v;
  }
  status(code: number) {
    this.statusCode = code;
    return this;
  }
  json(payload: any) {
    this.body = payload;
    return this;
  }
  end(raw?: string) {
    if (raw) {
      try {
        this.body = JSON.parse(raw);
      } catch {
        this.body = raw;
      }
    }
    return this;
  }
}

function createMockSupabase(initialDb: Record<string, any[]>, options?: { failCreateUser?: boolean }) {
  const db: Record<string, any[]> = {};
  for (const [k, v] of Object.entries(initialDb)) {
    db[k] = v.map((row) => ({ ...row }));
  }

  const tokenUserMap = new Map<string, { id: string; email: string }>([
    ['token-tenant-a-admin', { id: 'auth-a-admin', email: 'admin@tenant-a.tn' }],
    ['token-tenant-a-op', { id: 'auth-a-op', email: 'op@tenant-a.tn' }],
    ['token-platform-admin', { id: 'auth-sa-1', email: 'founder@nexvision.tn' }],
  ]);

  const createdAuthUsers: any[] = [];
  const deletedAuthUsers: string[] = [];
  const updatedAuthUsers: any[] = [];

  function makeBuilder(table: string) {
    let mode: 'select' | 'insert' | 'update' | 'delete' = 'select';
    let selectOpts: any = {};
    let selectCols = '*';
    let payload: any = null;
    const filters: Array<(row: any) => boolean> = [];
    let limitNum: number | null = null;
    let orderCol: string | null = null;
    let orderAsc = true;

    const getTable = () => {
      if (!db[table]) db[table] = [];
      return db[table];
    };

    const applyFilters = (rows: any[]) =>
      rows.filter((r) => filters.every((fn) => fn(r)));

    const execute = async (expectSingle: 'none' | 'single' | 'maybeSingle' = 'none') => {
      const rows = getTable();
      if (mode === 'insert') {
        const toInsert = (Array.isArray(payload) ? payload : [payload]).map((item) => ({
          id: item.id || randomUUID(),
          created_at: item.created_at || new Date().toISOString(),
          ...item,
        }));
        rows.push(...toInsert);
        if (expectSingle === 'single' || expectSingle === 'maybeSingle') {
          return { data: toInsert[0] || null, error: null };
        }
        return { data: toInsert, error: null };
      }

      if (mode === 'update') {
        const updatedRows: any[] = [];
        for (let i = 0; i < rows.length; i++) {
          if (filters.every((fn) => fn(rows[i]))) {
            rows[i] = { ...rows[i], ...payload };
            updatedRows.push(rows[i]);
          }
        }
        if (expectSingle === 'single') {
          return updatedRows.length > 0
            ? { data: updatedRows[0], error: null }
            : { data: null, error: { message: 'Row not found' } };
        }
        if (expectSingle === 'maybeSingle') {
          return { data: updatedRows[0] || null, error: null };
        }
        return { data: updatedRows, error: null };
      }

      if (mode === 'delete') {
        const kept = rows.filter((r) => !filters.every((fn) => fn(r)));
        db[table] = kept;
        return { data: null, error: null };
      }

      let matched = applyFilters(rows);
      if (table === 'tank_movements' && selectCols.includes('operations!inner(status)')) {
        const ops = db.operations || [];
        matched = matched.filter((tm) => {
          const op = ops.find((o) => o.id === tm.operation_id);
          return op && filters.every((fn) => fn({ ...tm, operations: op }));
        });
      }

      if (orderCol) {
        matched = [...matched].sort((a, b) => {
          const av = a[orderCol!];
          const bv = b[orderCol!];
          return orderAsc
            ? String(av || '').localeCompare(String(bv || ''))
            : String(bv || '').localeCompare(String(av || ''));
        });
      }

      const totalCount = matched.length;
      if (limitNum !== null) {
        matched = matched.slice(0, limitNum);
      }

      if (selectOpts?.head) {
        return { data: null, count: totalCount, error: null };
      }
      if (expectSingle === 'single') {
        return matched.length > 0
          ? { data: matched[0], count: totalCount, error: null }
          : { data: null, count: 0, error: { message: 'Not found' } };
      }
      if (expectSingle === 'maybeSingle') {
        return { data: matched[0] || null, count: totalCount, error: null };
      }
      return { data: matched, count: totalCount, error: null };
    };

    const builder: any = {
      select(cols = '*', opts: any = {}) {
        if (mode !== 'insert' && mode !== 'update' && mode !== 'delete') {
          mode = 'select';
        }
        selectCols = cols;
        selectOpts = opts || {};
        return builder;
      },
      insert(data: any) {
        mode = 'insert';
        payload = data;
        return builder;
      },
      update(data: any) {
        mode = 'update';
        payload = data;
        return builder;
      },
      delete() {
        mode = 'delete';
        return builder;
      },
      eq(col: string, val: any) {
        if (col === 'operations.status') {
          filters.push((r) => (r.operations ? r.operations.status === val : true));
        } else {
          filters.push((r) => r[col] === val);
        }
        return builder;
      },
      ilike(col: string, val: string) {
        const target = String(val || '').toLowerCase();
        filters.push((r) => String(r[col] || '').toLowerCase() === target);
        return builder;
      },
      order(col: string, opts?: { ascending?: boolean }) {
        orderCol = col;
        orderAsc = opts?.ascending !== false;
        return builder;
      },
      limit(n: number) {
        limitNum = n;
        return builder;
      },
      maybeSingle() {
        return execute('maybeSingle');
      },
      single() {
        return execute('single');
      },
      then(resolve: any, reject: any) {
        return execute('none').then(resolve, reject);
      },
    };
    return builder;
  }

  return {
    db,
    createdAuthUsers,
    deletedAuthUsers,
    updatedAuthUsers,
    from(table: string) {
      return makeBuilder(table);
    },
    async rpc(fnName: string, args: any) {
      if (fnName === 'get_next_bon_number') {
        return { data: `${args.p_type}-${args.p_year}-0001`, error: null };
      }
      if (fnName === 'init_tenant_erp_defaults') {
        return { data: true, error: null };
      }
      return { data: null, error: { message: `Unknown RPC ${fnName}` } };
    },
    auth: {
      async getUser(token: string) {
        const user = tokenUserMap.get(token);
        if (!user) return { data: { user: null }, error: { message: 'Invalid token' } };
        return { data: { user }, error: null };
      },
      admin: {
        async createUser(input: any) {
          if (options?.failCreateUser) {
            return { data: null, error: { message: 'Auth service failure' } };
          }
          if (input.email === 'already-in-auth@tenant-b.tn') {
            return { data: null, error: { message: 'User already registered' } };
          }
          const created = { id: `auth-${randomUUID()}`, email: input.email };
          createdAuthUsers.push(created);
          return { data: { user: created }, error: null };
        },
        async deleteUser(id: string) {
          deletedAuthUsers.push(id);
          return { data: null, error: null };
        },
        async updateUserById(id: string, upd: any) {
          updatedAuthUsers.push({ id, upd });
          return { data: { user: { id } }, error: null };
        },
      },
    },
  };
}

const TENANT_A = '11111111-1111-4111-8111-111111111111';
const TENANT_B = '22222222-2222-4222-8222-222222222222';
const PROFILE_A_ADMIN = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
const PROFILE_A_OP = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2';
const PROFILE_B_OP = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1';

function buildSeedDb() {
  const futureDate = new Date(Date.now() + 30 * 86_400_000).toISOString();
  const validRawKey = 'nxs_valid_tenant_a_secret_key_123456';
  const revokedRawKey = 'nxs_revoked_tenant_a_key_999999';
  return {
    validRawKey,
    revokedRawKey,
    tables: {
      tenants: [
        { id: TENANT_A, slug: 'huilerie-alpha', name: 'Huilerie Alpha', status: 'ACTIVE' },
        { id: TENANT_B, slug: 'huilerie-beta', name: 'Huilerie Beta', status: 'ACTIVE' },
      ],
      tenant_subscriptions: [
        {
          id: randomUUID(),
          tenant_id: TENANT_A,
          plan_code: 'PRO',
          status: 'ACTIVE',
          current_period_end: futureDate,
          grace_period_days: 7,
        },
        {
          id: randomUUID(),
          tenant_id: TENANT_B,
          plan_code: 'STARTER',
          status: 'ACTIVE',
          current_period_end: futureDate,
          grace_period_days: 7,
        },
      ],
      tenant_settings: [
        { tenant_id: TENANT_A, max_users: 5, max_tanks: 20, enable_api_keys: true },
        { tenant_id: TENANT_B, max_users: 5, max_tanks: 10, enable_api_keys: true },
      ],
      profiles: [
        {
          id: PROFILE_A_ADMIN,
          tenant_id: TENANT_A,
          auth_user_id: 'auth-a-admin',
          email: 'admin@tenant-a.tn',
          username: 'admin.a',
          display_name: 'Admin Alpha',
          role: 'admin',
          is_active: true,
          permissions: {},
        },
        {
          id: PROFILE_A_OP,
          tenant_id: TENANT_A,
          auth_user_id: 'auth-a-op',
          email: 'op@tenant-a.tn',
          username: 'op.a',
          display_name: 'Opérateur Alpha',
          role: 'operateur',
          is_active: true,
          permissions: { CUVES: { view: true, create: false } },
        },
        {
          id: PROFILE_B_OP,
          tenant_id: TENANT_B,
          auth_user_id: 'auth-b-op',
          email: 'op@tenant-b.tn',
          username: 'op.b',
          display_name: 'Opérateur Beta',
          role: 'operateur',
          is_active: true,
          permissions: {},
        },
      ],
      tenant_memberships: [
        {
          id: randomUUID(),
          tenant_id: TENANT_A,
          auth_user_id: 'auth-a-admin',
          profile_id: PROFILE_A_ADMIN,
          role: 'TENANT_ADMIN',
          is_active: true,
        },
        {
          id: randomUUID(),
          tenant_id: TENANT_A,
          auth_user_id: 'auth-a-op',
          profile_id: PROFILE_A_OP,
          role: 'OPERATOR',
          is_active: true,
        },
      ],
      platform_admins: [
        {
          id: 'pa-1',
          auth_user_id: 'auth-sa-1',
          email: 'founder@nexvision.tn',
          display_name: 'Founder Nexvision',
          role: 'SUPER_ADMIN',
          is_active: true,
        },
      ],
      tanks: [
        {
          id: 'cuve-a-1',
          tenant_id: TENANT_A,
          code: 'C01',
          name: 'Cuve Alpha 01',
          capacity: 10000,
          is_active: true,
          is_deleted: false,
        },
        {
          id: 'cuve-b-1',
          tenant_id: TENANT_B,
          code: 'C01',
          name: 'Cuve Beta 01',
          capacity: 10000,
          is_active: true,
          is_deleted: false,
        },
      ],
      parties: [
        {
          id: 'cli-a-1',
          tenant_id: TENANT_A,
          code: 'CLI-001',
          name: 'Client Alpha',
          is_active: true,
          is_deleted: false,
        },
        {
          id: 'cli-b-1',
          tenant_id: TENANT_B,
          code: 'CLI-001',
          name: 'Client Beta',
          is_active: true,
          is_deleted: false,
        },
      ],
      operations: [],
      tank_movements: [],
      movements: [],
      audit_logs: [],
      platform_audit_logs: [],
      security_events: [],
      website_leads: [],
      tenant_api_keys: [
        {
          id: '33333333-3333-4333-8333-333333333331',
          tenant_id: TENANT_A,
          name: 'Bascule Alpha',
          key_prefix: validRawKey.slice(0, 12),
          key_hash: createHash('sha256').update(validRawKey, 'utf8').digest('hex'),
          scopes: ['movements:write'],
          is_active: true,
          expires_at: null,
        },
        {
          id: '33333333-3333-4333-8333-333333333332',
          tenant_id: TENANT_A,
          name: 'Ancienne Clé Révoquée',
          key_prefix: revokedRawKey.slice(0, 12),
          key_hash: createHash('sha256').update(revokedRawKey, 'utf8').digest('hex'),
          scopes: ['movements:write'],
          is_active: false,
          expires_at: null,
        },
      ],
    },
  };
}

function walkFiles(dir: string, exts = ['.ts', '.tsx']): string[] {
  const out: string[] = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full, exts));
    else if (exts.some((e) => entry.name.endsWith(e))) out.push(full);
  }
  return out;
}

async function runTests() {
  let passed = 0;
  const check = async (label: string, fn: () => Promise<void> | void) => {
    await fn();
    passed++;
    console.log(`✅ [SEC-${String(passed).padStart(2, '0')}] ${label}`);
  };

  // 1. Offline Queue & Snapshot tenant isolation
  await check('Offline queue & snapshot isolation + cross-tenant expectedTenantId replay block', async () => {
    const storage = new MemoryStorage();
    setOfflineStorageScope(TENANT_A, PROFILE_A_ADMIN);
    saveOfflineSnapshot(
      PROFILE_A_ADMIN,
      {
        cachedAt: new Date().toISOString(),
        tanks: [],
        parties: [],
        operations: [],
        movements: [],
        appSettings: { company_name: 'Alpha' } as any,
        receptions: [],
        receptionPayments: [],
        productionBatches: [],
        grignonSales: [],
        purchases: [],
        expenses: [],
        employees: [],
        salaryAdvances: [],
        salaryPayments: [],
        auditLogs: [],
      },
      storage,
      TENANT_A
    );
    assert.equal(loadOfflineSnapshot(PROFILE_A_ADMIN, storage, TENANT_B), null);
    assert.equal(loadOfflineSnapshot(PROFILE_A_ADMIN, storage, TENANT_A)?.appSettings.company_name, 'Alpha');

    const tempExp = buildTempExpense(
      { label: 'Électricité Alpha', category: 'ENERGIE_ELECTRICITE', amount_tnd: 120, date: '2026-11-01', payment_mode: 'ESPECES', operator: 'Admin Alpha' },
      storage
    );
    enqueueOfflineAction(
      {
        type: 'CREATE_EXPENSE',
        payload: tempExp,
        tempRecord: tempExp,
        summary: 'Électricité Alpha',
        operator: 'Admin Alpha',
        tenantId: TENANT_A,
        profileId: PROFILE_A_ADMIN,
      },
      storage
    );
    assert.equal(getOfflineQueue(storage, TENANT_B, PROFILE_A_ADMIN).length, 0);
    assert.equal(getOfflineQueue(storage, TENANT_A, PROFILE_A_ADMIN).length, 1);

    // Attempt replay while expectedTenantId is TENANT_B
    const syncRes = await processOfflineQueue(
      {
        createParty: async () => ({} as any),
        createOliveReception: async () => ({} as any),
        createGrignonSale: async () => ({} as any),
        createPurchase: async () => ({} as any),
        createExpense: async () => {
          throw new Error('Should never execute cross-tenant offline action!');
        },
      },
      { storage, tenantId: TENANT_A, profileId: PROFILE_A_ADMIN, expectedTenantId: TENANT_B }
    );
    assert.equal(syncRes.syncedCount, 0);
    assert.equal(syncRes.failedCount, 1);
    assert.match(syncRes.failedItems[0].error, /tenant_id incompatible/);
  });

  // 2. /api/admin/users.ts cross-tenant PATCH tamper blocked + security_events logged
  await check('/api/admin/users blocks cross-tenant PATCH (403) and logs CROSS_TENANT_USER_TAMPER', async () => {
    const seed = buildSeedDb();
    const mock = createMockSupabase(seed.tables);
    const res = new MockRes();
    await adminUsersHandler(
      {
        method: 'PATCH',
        headers: { authorization: 'Bearer token-tenant-a-admin' },
        body: { id: PROFILE_B_OP, is_active: false },
      },
      res,
      mock
    );
    assert.equal(res.statusCode, 403);
    assert.equal(mock.db.security_events.length, 1);
    assert.equal(mock.db.security_events[0].event_type, 'CROSS_TENANT_USER_TAMPER');
    assert.equal(mock.db.security_events[0].severity, 'HIGH');
  });

  // 3. /api/admin/users.ts enforces max_users quota & 409 on Auth email collision (no hijack)
  await check('/api/admin/users enforces max_users quota and returns 409 without overwriting existing Auth email', async () => {
    const seed = buildSeedDb();
    seed.tables.tenant_settings[0].max_users = 2; // Tenant A already has 2 profiles
    const mock = createMockSupabase(seed.tables);
    const quotaRes = new MockRes();
    await adminUsersHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer token-tenant-a-admin' },
        body: {
          email: 'newop@tenant-a.tn',
          password: 'Password123!',
          display_name: 'Troisième Opérateur',
          role: 'operateur',
        },
      },
      quotaRes,
      mock
    );
    assert.equal(quotaRes.statusCode, 403);
    assert.match(quotaRes.body.error, /Quota utilisateurs atteint/);

    // Raise quota & test Auth duplicate email returns 409 without calling updateUserById
    mock.db.tenant_settings[0].max_users = 10;
    const dupRes = new MockRes();
    await adminUsersHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer token-tenant-a-admin' },
        body: {
          email: 'already-in-auth@tenant-b.tn',
          password: 'Password123!',
          display_name: 'Collision Auth',
          role: 'operateur',
        },
      },
      dupRes,
      mock
    );
    assert.equal(dupRes.statusCode, 409);
    assert.equal(mock.updatedAuthUsers.length, 0);
  });

  // 4. /api/admin/users.ts blocks non-admin and suspended tenants
  await check('/api/admin/users rejects non-admin operators (403) and suspended tenants (403)', async () => {
    const seed = buildSeedDb();
    const mock = createMockSupabase(seed.tables);
    const opRes = new MockRes();
    await adminUsersHandler(
      { method: 'GET', headers: { authorization: 'Bearer token-tenant-a-op' } },
      opRes,
      mock
    );
    assert.equal(opRes.statusCode, 403);

    mock.db.tenants[0].status = 'SUSPENDED';
    const suspRes = new MockRes();
    await adminUsersHandler(
      { method: 'GET', headers: { authorization: 'Bearer token-tenant-a-admin' } },
      suspRes,
      mock
    );
    assert.equal(suspRes.statusCode, 403);
  });

  // 5. /api/movement.ts per-tenant SHA-256 API key isolation, revoked/invalid/suspended rejections
  await check('/api/movement authenticates SHA-256 tenant_api_keys, scopes tenant_id, blocks revoked/invalid/suspended', async () => {
    const seed = buildSeedDb();
    const mock = createMockSupabase(seed.tables);

    // Valid key for Tenant A using C01 / CLI-001 (must resolve Alpha's cuve-a-1 & cli-a-1, NOT Beta's!)
    const okRes = new MockRes();
    await movementHandler(
      {
        method: 'POST',
        headers: { 'x-api-key': seed.validRawKey },
        body: { cuve_id: 'C01', client_id: 'CLI-001', quantite: 250, type_mouvement: 'ENTREE' },
      },
      okRes,
      mock
    );
    assert.equal(okRes.statusCode, 200);
    assert.equal(okRes.body.mouvement.tenantId, TENANT_A);
    assert.equal(okRes.body.mouvement.cuveId, 'cuve-a-1');
    assert.equal(okRes.body.mouvement.clientId, 'cli-a-1');

    // Revoked key -> 403
    const revRes = new MockRes();
    await movementHandler(
      {
        method: 'POST',
        headers: { 'x-api-key': seed.revokedRawKey },
        body: { cuve_id: 'C01', client_id: 'CLI-001', quantite: 100 },
      },
      revRes,
      mock
    );
    assert.equal(revRes.statusCode, 403);

    // Invalid key -> 401 + INVALID_API_KEY security event
    const badRes = new MockRes();
    await movementHandler(
      {
        method: 'POST',
        headers: { 'x-api-key': 'nxs_invalid_attacker_key_0000' },
        body: { cuve_id: 'C01', client_id: 'CLI-001', quantite: 100 },
      },
      badRes,
      mock
    );
    assert.equal(badRes.statusCode, 401);
    assert.equal(mock.db.security_events.some((e) => e.event_type === 'INVALID_API_KEY'), true);

    // Suspended tenant -> 403
    mock.db.tenants[0].status = 'SUSPENDED';
    const suspRes = new MockRes();
    await movementHandler(
      {
        method: 'POST',
        headers: { 'x-api-key': seed.validRawKey },
        body: { cuve_id: 'C01', client_id: 'CLI-001', quantite: 50 },
      },
      suspRes,
      mock
    );
    assert.equal(suspRes.statusCode, 403);
  });

  // 6. Super Admin platform_admins enforcement, audited support-access, SHA-256 api-keys, atomic onboarding rollback
  await check('Super Admin routes enforce platform_admins, audited support reason, SHA-256 key hash & rollback', async () => {
    const seed = buildSeedDb();
    const mock = createMockSupabase(seed.tables);

    // Non-platform-admin (even Tenant A admin) must get 403
    const deniedRes = new MockRes();
    await saTenantsHandler(
      { method: 'GET', headers: { authorization: 'Bearer token-tenant-a-admin' } },
      deniedRes,
      mock
    );
    assert.equal(deniedRes.statusCode, 403);

    // Support access rejects short reason (< 8 chars)
    const badReasonRes = new MockRes();
    await saSupportAccessHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer token-platform-admin' },
        body: { tenant_id: TENANT_A, reason: 'court' },
      },
      badReasonRes,
      mock
    );
    assert.equal(badReasonRes.statusCode, 400);

    // Valid support access logs to platform_audit_logs
    const okSupportRes = new MockRes();
    await saSupportAccessHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer token-platform-admin' },
        body: { tenant_id: TENANT_A, reason: 'Vérification quota bascule client' },
      },
      okSupportRes,
      mock
    );
    assert.equal(okSupportRes.statusCode, 200);
    assert.equal(
      mock.db.platform_audit_logs.some((l) => l.action === 'AUDITED_SUPPORT_ACCESS'),
      true
    );

    // API keys creation stores SHA-256 hash and returns raw secret once
    const keyRes = new MockRes();
    await saApiKeysHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer token-platform-admin' },
        body: { tenant_id: TENANT_A, name: 'Bascule Sud' },
      },
      keyRes,
      mock
    );
    assert.equal(keyRes.statusCode, 201);
    assert.ok(keyRes.body.rawSecretKey.startsWith('nxs_'));
    const storedHash = createHash('sha256').update(keyRes.body.rawSecretKey, 'utf8').digest('hex');
    assert.equal(mock.db.tenant_api_keys.some((k) => k.key_hash === storedHash), true);

    // Onboarding rollback when Auth fails
    const failMock = createMockSupabase(seed.tables, { failCreateUser: true });
    const countBefore = failMock.db.tenants.length;
    const onboardFailRes = new MockRes();
    await saTenantsHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer token-platform-admin' },
        body: {
          name: 'Huilerie Gamma',
          slug: 'huilerie-gamma',
          contact_email: 'gamma@example.tn',
          owner_email: 'owner@gamma.tn',
          owner_password: 'StrongPassword123',
        },
      },
      onboardFailRes,
      failMock
    );
    assert.equal(onboardFailRes.statusCode, 400);
    assert.equal(failMock.db.tenants.length, countBefore);
  });

  // 7. Website /api/contact.ts lead validation & insertion
  await check('/apps/website/api/contact validates inputs (400) and stores website_leads (201)', async () => {
    const seed = buildSeedDb();
    const mock = createMockSupabase(seed.tables);

    const badRes = new MockRes();
    await websiteContactHandler(
      {
        method: 'POST',
        headers: {},
        body: { full_name: 'A', email: 'invalid-email', message: 'hi' },
      },
      badRes,
      mock
    );
    assert.equal(badRes.statusCode, 400);

    const okRes = new MockRes();
    await websiteContactHandler(
      {
        method: 'POST',
        headers: {},
        body: {
          full_name: 'Mohamed Ali',
          company_name: 'Huilerie Kairouan',
          email: 'direction@kairouan-huile.tn',
          phone: '+216 22 111 222',
          product_interest: 'OLIVERPA_ERP',
          message: 'Nous souhaitons planifier une démonstration pour 3 lignes de trituration.',
        },
      },
      okRes,
      mock
    );
    assert.equal(okRes.statusCode, 201);
    assert.equal(mock.db.website_leads.length, 1);
    assert.equal(mock.db.website_leads[0].status, 'NEW');
  });

  // 8. Static security scan across all 3 frontend apps
  await check('Static security scan across root src/, apps/super-admin/src/, apps/website/src/', async () => {
    const rootDir = process.cwd();
    const targets = [
      ...walkFiles(path.join(rootDir, 'src')),
      ...walkFiles(path.join(rootDir, 'apps/super-admin/src')),
      ...walkFiles(path.join(rootDir, 'apps/website/src')),
    ];
    assert.ok(targets.length > 10, 'Expected frontend source files');

    const forbiddenPatterns: Array<{ name: string; regex: RegExp }> = [
      { name: 'SUPABASE_SECRET_KEY / SERVICE_ROLE in client bundle', regex: /SUPABASE_SECRET_KEY|SUPABASE_SERVICE_ROLE_KEY/ },
      { name: "Legacy single-tenant app_settings id='default'", regex: /\.eq\(\s*['"]id['"]\s*,\s*['"]default['"]\s*\)/ },
      { name: "Hardcoded single-tenant 'cli-huilerie-propre'", regex: /['"]cli-huilerie-propre['"]/ },
      { name: 'Forbidden window.alert / window.open', regex: /\bwindow\.(alert|open)\s*\(/ },
    ];

    const violations: string[] = [];
    for (const file of targets) {
      const content = fs.readFileSync(file, 'utf8');
      for (const pat of forbiddenPatterns) {
        if (pat.regex.test(content)) {
          violations.push(`${path.relative(rootDir, file)} -> ${pat.name}`);
        }
      }
    }
    assert.deepEqual(violations, [], `Static violations detected:\n${violations.join('\n')}`);
  });

  console.log(`\n🎉 TOUS LES ${passed} TESTS DE SÉCURITÉ MULTI-TENANT SONT VALIDÉS.`);
}

runTests().catch((err) => {
  console.error('❌ ÉCHEC TEST SÉCURITÉ:', err);
  process.exit(1);
});
