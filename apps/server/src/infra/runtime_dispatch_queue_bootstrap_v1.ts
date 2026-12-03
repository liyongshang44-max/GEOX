// apps/server/src/infra/runtime_dispatch_queue_bootstrap_v1.ts
// Purpose: materialize the legacy AO-ACT dispatch queue under the external database-platform bootstrap identity.
// Boundary: one-shot administrative DDL/DML only; the long-running Runtime validates this contract and never performs the migration shim.

import { Pool } from "pg";

export const RUNTIME_DISPATCH_QUEUE_RELATION_V1 = "public.dispatch_queue_v1" as const;
export const RUNTIME_DISPATCH_QUEUE_COMMAND_UNIQUE_V1 = "dispatch_queue_v1_command_unique" as const;

export async function ensureRuntimeDispatchQueueSchemaV1(pool: Pool): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS public.dispatch_queue_v1 (
      queue_id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      project_id TEXT NOT NULL,
      group_id TEXT NOT NULL,
      act_task_id TEXT NOT NULL,
      command_id TEXT NOT NULL,
      task_fact_id TEXT NOT NULL,
      outbox_fact_id TEXT NOT NULL,
      device_id TEXT,
      downlink_topic TEXT,
      qos INTEGER NOT NULL DEFAULT 1,
      retain BOOLEAN NOT NULL DEFAULT false,
      adapter_hint TEXT,
      state TEXT NOT NULL,
      claim_id TEXT,
      lease_token TEXT,
      leased_by TEXT,
      lease_expires_at TIMESTAMPTZ,
      lease_expire_at BIGINT,
      claimed_by TEXT,
      claimed_ts BIGINT,
      lease_until_ts BIGINT,
      publish_fact_id TEXT,
      ack_fact_id TEXT,
      receipt_fact_id TEXT,
      dispatch_started BOOLEAN NULL,
      attempt_no INTEGER NOT NULL DEFAULT 0,
      attempt_count INTEGER NOT NULL DEFAULT 0,
      last_error TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      CONSTRAINT dispatch_queue_v1_state_ck
        CHECK (state IN ('CREATED','READY','DISPATCHED','ACKED','SUCCEEDED','FAILED')),
      CONSTRAINT dispatch_queue_v1_task_unique
        UNIQUE (tenant_id, project_id, group_id, act_task_id),
      CONSTRAINT dispatch_queue_v1_command_unique
        UNIQUE (tenant_id, project_id, group_id, command_id)
    );
    CREATE INDEX IF NOT EXISTS idx_dispatch_queue_v1_ready
      ON public.dispatch_queue_v1 (tenant_id, project_id, group_id, state, created_at);
    CREATE INDEX IF NOT EXISTS idx_dispatch_queue_v1_outbox
      ON public.dispatch_queue_v1 (outbox_fact_id);

    ALTER TABLE public.dispatch_queue_v1 ADD COLUMN IF NOT EXISTS command_id TEXT;
    ALTER TABLE public.dispatch_queue_v1 ADD COLUMN IF NOT EXISTS claim_id TEXT;
    ALTER TABLE public.dispatch_queue_v1 ADD COLUMN IF NOT EXISTS claimed_by TEXT;
    ALTER TABLE public.dispatch_queue_v1 ADD COLUMN IF NOT EXISTS claimed_ts BIGINT;
    ALTER TABLE public.dispatch_queue_v1 ADD COLUMN IF NOT EXISTS lease_until_ts BIGINT;
    ALTER TABLE public.dispatch_queue_v1 ADD COLUMN IF NOT EXISTS lease_expire_at BIGINT;
    ALTER TABLE public.dispatch_queue_v1 ADD COLUMN IF NOT EXISTS attempt_no INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE public.dispatch_queue_v1 ADD COLUMN IF NOT EXISTS attempt_count INTEGER NOT NULL DEFAULT 0;
    -- Existing NULL is legacy/unknown. Never backfill or default it to FALSE.
    ALTER TABLE public.dispatch_queue_v1 ADD COLUMN IF NOT EXISTS dispatch_started BOOLEAN;

    UPDATE public.dispatch_queue_v1
       SET command_id = act_task_id
     WHERE command_id IS NULL OR command_id = '';
    ALTER TABLE public.dispatch_queue_v1 ALTER COLUMN command_id SET NOT NULL;

    DO $dispatch_queue$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_catalog.pg_constraint
         WHERE conname = '${RUNTIME_DISPATCH_QUEUE_COMMAND_UNIQUE_V1}'
           AND conrelid = 'public.dispatch_queue_v1'::regclass
      ) THEN
        ALTER TABLE public.dispatch_queue_v1
          ADD CONSTRAINT dispatch_queue_v1_command_unique
          UNIQUE (tenant_id, project_id, group_id, command_id);
      END IF;
    END
    $dispatch_queue$;
  `);

  // Canonical receipt uniqueness must be materialized by the administrative
  // bootstrap before the guarded Runtime query shim validates the relation.
  await pool.query(`
    CREATE SCHEMA IF NOT EXISTS geox_b3a_receipt_v1;
    REVOKE ALL ON SCHEMA geox_b3a_receipt_v1 FROM PUBLIC, geox_runtime_v1;
    GRANT USAGE ON SCHEMA geox_b3a_receipt_v1 TO geox_runtime_v1;
    CREATE TABLE IF NOT EXISTS geox_b3a_receipt_v1.ao_act_receipt_task_guard_v1 (
      tenant_id text NOT NULL,
      project_id text NOT NULL,
      group_id text NOT NULL,
      act_task_id text NOT NULL,
      receipt_fact_id text NOT NULL,
      receipt_sha256 text NOT NULL,
      first_idempotency_key text NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT ao_act_receipt_task_guard_v1_pk PRIMARY KEY
        (tenant_id, project_id, group_id, act_task_id),
      CONSTRAINT ao_act_receipt_task_guard_v1_fact_unique UNIQUE (receipt_fact_id)
    );
    REVOKE ALL PRIVILEGES ON TABLE geox_b3a_receipt_v1.ao_act_receipt_task_guard_v1 FROM PUBLIC, geox_runtime_v1;
    GRANT SELECT, INSERT ON TABLE geox_b3a_receipt_v1.ao_act_receipt_task_guard_v1 TO geox_runtime_v1;
  `);
  const fence = await pool.query(`
    SELECT
      EXISTS (SELECT 1 FROM pg_catalog.pg_attribute
        WHERE attrelid='public.dispatch_queue_v1'::regclass AND attname='dispatch_started'
          AND attnum>0 AND NOT attisdropped AND atttypid='boolean'::regtype
          AND NOT attnotnull AND NOT atthasdef) AS nullable_boolean_no_default,
      (SELECT count(*)::int FROM pg_catalog.pg_attribute
        WHERE attrelid='geox_b3a_receipt_v1.ao_act_receipt_task_guard_v1'::regclass
          AND attnum>0 AND NOT attisdropped AND attnotnull
          AND ((attname IN ('tenant_id','project_id','group_id','act_task_id','receipt_fact_id','receipt_sha256','first_idempotency_key') AND atttypid='text'::regtype)
            OR (attname='created_at' AND atttypid='timestamptz'::regtype))) = 8 AS exact_required_columns,
      EXISTS (SELECT 1 FROM pg_catalog.pg_constraint
        WHERE conrelid='geox_b3a_receipt_v1.ao_act_receipt_task_guard_v1'::regclass
          AND conname='ao_act_receipt_task_guard_v1_pk' AND contype='p' AND convalidated
          AND pg_catalog.pg_get_constraintdef(oid)='PRIMARY KEY (tenant_id, project_id, group_id, act_task_id)') AS scoped_primary_key,
      EXISTS (SELECT 1 FROM pg_catalog.pg_constraint
        WHERE conrelid='geox_b3a_receipt_v1.ao_act_receipt_task_guard_v1'::regclass
          AND conname='ao_act_receipt_task_guard_v1_fact_unique' AND contype='u' AND convalidated
          AND pg_catalog.pg_get_constraintdef(oid)='UNIQUE (receipt_fact_id)') AS unique_fact_id,
      pg_catalog.has_table_privilege('geox_runtime_v1','geox_b3a_receipt_v1.ao_act_receipt_task_guard_v1','SELECT')
        AND pg_catalog.has_table_privilege('geox_runtime_v1','geox_b3a_receipt_v1.ao_act_receipt_task_guard_v1','INSERT')
        AND NOT pg_catalog.has_table_privilege('geox_runtime_v1','geox_b3a_receipt_v1.ao_act_receipt_task_guard_v1','UPDATE, DELETE, TRUNCATE')
        AND NOT pg_catalog.has_schema_privilege('geox_runtime_v1','public','CREATE')
        AND pg_catalog.has_schema_privilege('geox_runtime_v1','geox_b3a_receipt_v1','USAGE')
        AND NOT pg_catalog.has_schema_privilege('geox_runtime_v1','geox_b3a_receipt_v1','CREATE')
        AND NOT EXISTS (
          SELECT 1 FROM pg_catalog.pg_roles r
          WHERE r.rolname IN ('geox_telemetry_ingest_v1','geox_jobs_v1','geox_executor_runtime_v1')
          AND (pg_catalog.has_schema_privilege(r.oid,'geox_b3a_receipt_v1','USAGE, CREATE')
            OR pg_catalog.has_table_privilege(r.oid,'geox_b3a_receipt_v1.ao_act_receipt_task_guard_v1','SELECT, INSERT, UPDATE, DELETE, TRUNCATE'))
        ) AS runtime_minimum_acl
  `);
  if (!fence.rows[0] || Object.values(fence.rows[0]).some(value => value !== true)) {
    throw new Error("B3A_FENCE_RECEIPT_SCHEMA_PREPROVISION_MISMATCH:" + JSON.stringify(fence.rows[0] ?? {}));
  }

  const verification = await pool.query<{
    relation_exists: boolean;
    command_not_null: boolean;
    command_unique_exists: boolean;
    pending_backfill_count: string;
  }>(`
    SELECT pg_catalog.to_regclass('${RUNTIME_DISPATCH_QUEUE_RELATION_V1}') IS NOT NULL AS relation_exists,
           COALESCE((
             SELECT attribute.attnotnull
               FROM pg_catalog.pg_attribute AS attribute
              WHERE attribute.attrelid = '${RUNTIME_DISPATCH_QUEUE_RELATION_V1}'::regclass
                AND attribute.attname = 'command_id'
                AND attribute.attnum > 0
                AND NOT attribute.attisdropped
           ), false) AS command_not_null,
           EXISTS (
             SELECT 1 FROM pg_catalog.pg_constraint
              WHERE conname = '${RUNTIME_DISPATCH_QUEUE_COMMAND_UNIQUE_V1}'
                AND conrelid = '${RUNTIME_DISPATCH_QUEUE_RELATION_V1}'::regclass
           ) AS command_unique_exists,
           (SELECT pg_catalog.count(*)::text
              FROM public.dispatch_queue_v1
             WHERE command_id IS NULL OR command_id = '') AS pending_backfill_count
  `);
  const row = verification.rows[0];
  if (!row?.relation_exists || !row.command_not_null || !row.command_unique_exists || row.pending_backfill_count !== "0") {
    throw new Error("RUNTIME_DISPATCH_QUEUE_SCHEMA_NOT_ESTABLISHED");
  }
}

export async function runRuntimeDispatchQueueBootstrapFromEnvironmentV1(): Promise<void> {
  const adminDatabaseUrl = String(process.env.GEOX_DB_PLATFORM_ADMIN_DATABASE_URL || "").trim();
  if (!adminDatabaseUrl) throw new Error("RUNTIME_DISPATCH_QUEUE_ADMIN_DATABASE_URL_REQUIRED");
  if (String(process.env.GEOX_RUNTIME_DATABASE_URL || "").trim() === adminDatabaseUrl) {
    throw new Error("RUNTIME_DISPATCH_QUEUE_RUNTIME_CREDENTIAL_FORBIDDEN");
  }
  const pool = new Pool({ connectionString: adminDatabaseUrl, max: 1 });
  try {
    await ensureRuntimeDispatchQueueSchemaV1(pool);
    console.log(JSON.stringify({ status: "PASS", relation: RUNTIME_DISPATCH_QUEUE_RELATION_V1 }));
  } finally {
    await pool.end();
  }
}
