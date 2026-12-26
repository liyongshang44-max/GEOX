// GEOX/apps/server/src/routes/openapi_v1.ts

import type { FastifyInstance } from "fastify"; // Fastify instance type.
import { SALES_CRITICAL_OPENAPI_PATHS_V1, SALES_CRITICAL_OPENAPI_SCHEMAS_V1 } from "./openapi_sales_critical_overlay_v1.js";
import { applySalesCriticalOpenApiGovernanceDefaultsV1 } from "./openapi_sales_critical_governance_defaults_v1.js";

function buildOpenApiSpec() { // Build a minimal Commercial v1 OpenAPI document.
  const spec = {
    openapi: "3.0.3",
    info: {
      title: "GEOX Commercial API",
      version: "v1",
      description: "GEOX Commercial v1 minimal OpenAPI covering auth, devices, fields, telemetry, alerts, exports, operations, and dashboard."
    },
    servers: [
      { url: "http://127.0.0.1:3001", description: "Local development" }
    ],
    tags: [
      { name: "auth", description: "Authentication and session info" },
      { name: "devices", description: "Device registration, credentials, and device console" },
      { name: "fields", description: "Fields, seasons, bindings, and field workbench" },
      { name: "telemetry", description: "Telemetry queries and device heartbeat" },
      { name: "alerts", description: "Alert rules, events, and notification records" },
      { name: "exports", description: "Evidence export and audit downloads" },
      { name: "operations", description: "Approvals, execution, and operations workbench" },
      { name: "acceptance", description: "Acceptance evaluation and execution verification" },
      { name: "security", description: "Security audit, fail-safe, and manual takeover" },
      { name: "judge", description: "Judge V2 evaluation and result query" },
      { name: "dashboard", description: "Commercial dashboard overview" },
      { name: "customer", description: "Customer facade read-only APIs" },
      { name: "Operator Twin", description: "Operator Twin Workbench read and recommendation submission APIs" }
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: "http",
          scheme: "bearer",
          bearerFormat: "Token"
        }
      },
      schemas: {
        SkillSafetyBoundaryV1: {
          type: "object",
          properties: {
            note: { type: "string", example: "skill_trace is not an authorization token; skill_run success is not acceptance pass" },
          }
        },
        SkillBindingSecurityMetadataV1: {
          type: "object",
          required: ["reason", "security_boundary_version"],
          properties: {
            reason: { type: "string" },
            security_boundary_version: { type: "string", example: "skill_safety_boundary_v1" }
          }
        },
        SkillForbiddenOutputActionV1: {
          type: "string",
          enum: ["approval_decision", "act_task_id", "dispatch_command", "device_command", "acceptance_result_override", "roi_override"]
        },
        SecurityAuditResultV1: {
          type: "string",
          enum: ["ALLOW", "DENY", "ERROR"]
        },
        SecurityAuditEventV1: {
          type: "object",
          properties: {
            audit_event_id: { type: "string" },
            tenant_id: { type: "string" },
            project_id: { type: "string" },
            group_id: { type: "string" },
            actor_id: { type: "string", nullable: true },
            token_id: { type: "string", nullable: true },
            action: { type: "string" },
            target_type: { type: "string" },
            target_id: { type: "string", nullable: true },
            result: { $ref: "#/components/schemas/SecurityAuditResultV1" }
          }
        },
        FailSafeEventV1: { type: "object", properties: { fail_safe_event_id: { type: "string" }, trigger_type: { type: "string" }, severity: { type: "string" }, status: { type: "string" } } },
        ManualTakeoverV1: { type: "object", properties: { takeover_id: { type: "string" }, fail_safe_event_id: { type: "string" }, status: { type: "string" } } },
        DeviceRegistrationRequest: {
          type: "object",
          required: ["device_id", "device_mode", "device_template"],
          properties: {
            device_id: { type: "string" },
            display_name: { type: "string" },
            device_mode: { type: "string", enum: ["real", "simulator"], description: "Device onboarding mode contract." },
            device_template: { type: "string", description: "Unified device template field (preferred)." },
            template_code: { type: "string", description: "Legacy alias of device_template; kept for compatibility." }
          }
        },
        HeartbeatRequest: {
          type: "object",
          properties: {
            battery_percent: { type: "number" },
            signal_dbm: { type: "number" },
            fw_ver: { type: "string" }
          }
        },
        EvidenceExportCreateRequest: {
          type: "object",
          required: ["scope_type"],
          properties: {
            scope_type: { type: "string", enum: ["TENANT", "FIELD", "DEVICE"] },
            field_id: { type: "string" },
            device_id: { type: "string" },
            export_format: { type: "string", enum: ["JSON", "CSV", "PDF"] },
            export_language: { type: "string", enum: ["zh-CN", "en-US"] }
          }
        },
        CustomerReportsListResponseV1: {
          type: "object",
          required: ["ok", "reports"],
          properties: {
            ok: { type: "boolean" },
            reports: { type: "array", items: { type: "object", additionalProperties: true } }
          },
          additionalProperties: true
        },
        CustomerFieldsListResponseV1: {
          type: "object",
          required: ["ok", "fields"],
          properties: {
            ok: { type: "boolean" },
            fields: { type: "array", items: { type: "object", additionalProperties: true } }
          },
          additionalProperties: true
        },
        CustomerOperationsListResponseV1: {
          type: "object",
          required: ["ok", "operations"],
          properties: {
            ok: { type: "boolean" },
            operations: { type: "array", items: { type: "object", additionalProperties: true } }
          },
          additionalProperties: true
        },
        EvidenceExportJobsListResponseV1: {
          type: "object",
          required: ["ok", "jobs"],
          properties: {
            ok: { type: "boolean" },
            jobs: { type: "array", items: { type: "object", additionalProperties: true } }
          },
          additionalProperties: true
        },
        EvidenceExportJobCreateResponseV1: {
          type: "object",
          required: ["ok", "job"],
          properties: {
            ok: { type: "boolean" },
            job: { type: "object", additionalProperties: true }
          },
          additionalProperties: true
        },

        EvidencePackSummaryV1: {
          type: "object",
          required: [
            "status",
            "summary",
            "photos_logs_metrics_trace_summary",
            "evidence_count",
            "receipt_present",
            "acceptance_present"
          ],
          properties: {
            status: {
              type: "string",
              enum: ["READY", "PENDING", "MISSING", "FAILED"],
              description: "Backend evidence pack summary status."
            },
            summary: {
              type: "string",
              nullable: true,
              description: "Customer-safe evidence pack summary text."
            },
            photos_logs_metrics_trace_summary: {
              type: "string",
              nullable: true,
              description: "Customer-safe summary of photos, logs, metrics, and trace evidence."
            },
            evidence_count: { type: "integer", minimum: 0 },
            receipt_present: { type: "boolean" },
            acceptance_present: { type: "boolean" },
            manifest: {
              type: "string",
              nullable: true,
              description: "Customer-safe manifest label only. Must not expose local paths, S3/MinIO paths, or raw manifest JSON."
            },
            sha256: {
              type: "string",
              nullable: true,
              pattern: "^[a-fA-F0-9]{64}$",
              description: "Optional SHA-256 checksum when generated by backend."
            },
            download_url: {
              type: "string",
              nullable: true,
              description: "Optional customer-safe relative download URL. Must not expose internal object storage paths."
            },
            insufficient_reason: { type: "string", nullable: true },
            generated_at: { type: "string", format: "date-time", nullable: true }
          },
          additionalProperties: false
        },
        AlertRuleRequest: {
          type: "object",
          required: ["rule_id", "metric_key", "operator", "threshold_value"],
          properties: {
            rule_id: { type: "string" },
            metric_key: { type: "string" },
            operator: { type: "string", enum: [">", ">=", "<", "<=", "=", "!="] },
            threshold_value: { type: "number" },
            window_minutes: { type: "integer" },
            device_id: { type: "string" },
            field_id: { type: "string" },
            notify_channels: {
              type: "array",
              items: { type: "string", enum: ["INAPP", "WEBHOOK", "EMAIL", "SMS", "WECHAT", "DINGTALK"] }
            }
          }
        },
        AlertV1: {
          type: "object",
          required: [
            "type",
            "version",
            "alert_id",
            "category",
            "severity",
            "status",
            "title",
            "message",
            "recommended_action",
            "reasons",
            "source_refs",
            "triggered_at",
            "object_type",
            "object_id",
            "tenant_id",
            "project_id",
            "group_id"
          ],
          properties: {
            type: { type: "string", enum: ["alert_v1"] },
            version: { type: "string", enum: ["v1"] },
            alert_id: { type: "string" },
            category: { type: "string" },
            severity: { type: "string", enum: ["LOW", "MEDIUM", "HIGH", "CRITICAL"] },
            status: { type: "string", enum: ["OPEN", "ACKED", "CLOSED"] },
            title: { type: "string" },
            message: { type: "string" },
            recommended_action: { type: "string" },
            reasons: { type: "array", items: { type: "string" } },
            source_refs: {
              type: "array",
              items: {
                type: "object",
                required: ["type", "id"],
                properties: {
                  type: { type: "string" },
                  id: { type: "string" },
                  uri: { type: "string" },
                  ts_ms: { type: "integer", format: "int64" }
                }
              }
            },
            triggered_at: { type: "string", format: "date-time", description: "ISO-8601 timestamp string." },
            object_type: { type: "string", enum: ["OPERATION", "DEVICE", "FIELD", "SYSTEM"] },
            object_id: { type: "string" },
            tenant_id: { type: "string" },
            project_id: { type: "string" },
            group_id: { type: "string" }
          }
        },
        AlertListResponseV1: {
          type: "object",
          required: ["ok", "items"],
          properties: {
            ok: { type: "boolean" },
            items: {
              type: "array",
              items: { '$ref': "#/components/schemas/AlertV1" }
            }
          }
        },
        AlertSummaryResponseV1: {
          type: "object",
          required: ["ok", "total", "by_severity", "by_status", "by_category"],
          properties: {
            ok: { type: "boolean" },
            total: { type: "integer" },
            by_severity: {
              type: "object",
              required: ["LOW", "MEDIUM", "HIGH", "CRITICAL"],
              properties: {
                LOW: { type: "integer", minimum: 0 },
                MEDIUM: { type: "integer", minimum: 0 },
                HIGH: { type: "integer", minimum: 0 },
                CRITICAL: { type: "integer", minimum: 0 }
              }
            },
            by_status: {
              type: "object",
              required: ["OPEN", "ACKED", "CLOSED"],
              properties: {
                OPEN: { type: "integer", minimum: 0 },
                ACKED: { type: "integer", minimum: 0 },
                CLOSED: { type: "integer", minimum: 0 }
              }
            },
            by_category: {
              type: "object",
              additionalProperties: { type: "integer", minimum: 0 }
            }
          }
        },
        WorkflowStatusV1: {
          type: "string",
          enum: ["OPEN", "ASSIGNED", "IN_PROGRESS", "ACKED", "RESOLVED", "CLOSED"]
        },
        PriorityV1: {
          type: "integer",
          enum: [1, 2, 3, 4],
          description: "Priority enum mapped as P1=1, P2=2, P3=3, P4=4."
        },
        AlertWorkItemV1: {
          allOf: [
            { '$ref': "#/components/schemas/AlertV1" },
            {
              type: "object",
              required: ["workflow_status", "assignee", "priority", "sla_due_at", "sla_breached", "last_note", "field_id", "operation_plan_id", "device_id"],
              properties: {
                workflow_status: { '$ref': "#/components/schemas/WorkflowStatusV1" },
                assignee: {
                  type: "object",
                  required: ["actor_id", "name"],
                  properties: {
                    actor_id: { type: "string", nullable: true },
                    name: { type: "string", nullable: true }
                  }
                },
                priority: { '$ref': "#/components/schemas/PriorityV1" },
                sla_due_at: { type: "integer", format: "int64", nullable: true },
                sla_breached: { type: "boolean" },
                last_note: { type: "string", nullable: true },
                field_id: { type: "string", nullable: true },
                operation_plan_id: { type: "string", nullable: true },
                device_id: { type: "string", nullable: true }
              }
            }
          ]
        },
        AlertWorkboardListResponseV1: {
          type: "object",
          required: ["ok", "items", "total"],
          properties: {
            ok: { type: "boolean" },
            items: { type: "array", items: { '$ref': "#/components/schemas/AlertWorkItemV1" } },
            total: { type: "integer", minimum: 0 }
          }
        },
        AlertWorkflowWriteRequestV1: {
          type: "object",
          properties: {
            assignee_actor_id: { type: "string" },
            assignee_name: { type: "string" },
            priority: { '$ref': "#/components/schemas/PriorityV1" },
            sla_due_at: { type: "integer", format: "int64", nullable: true },
            note: { type: "string" },
            expected_version: { type: "integer", minimum: 0 }
          }
        },
        AlertWorkflowWriteResponseV1: {
          type: "object",
          required: ["ok", "alert_id", "workflow_status", "version", "updated_by", "updated_at"],
          properties: {
            ok: { type: "boolean" },
            alert_id: { type: "string" },
            workflow_status: { '$ref': "#/components/schemas/WorkflowStatusV1" },
            version: { type: "integer", minimum: 0 },
            updated_by: { type: "string" },
            updated_at: { type: "integer", format: "int64" }
          }
        },
        FieldPortfolioItemV1: {
          type: "object",
          required: [
            "field_id",
            "field_name",
            "risk",
            "alert_summary",
            "pending_acceptance_summary",
            "latest_operation",
            "cost_summary",
            "telemetry"
          ],
          properties: {
            field_id: { type: "string" },
            field_name: { type: "string", nullable: true },
            field_memory: {
              type: "object",
              required: ["field_response_memory", "device_reliability_memory", "skill_performance_memory"],
              properties: {
                field_response_memory: { type: "array", items: { "$ref": "#/components/schemas/FieldMemorySummaryItemV1" } },
                device_reliability_memory: { type: "array", items: { "$ref": "#/components/schemas/FieldMemorySummaryItemV1" } },
                skill_performance_memory: { type: "array", items: { "$ref": "#/components/schemas/FieldMemorySummaryItemV1" } }
              }
            },
            risk: {
              type: "object",
              required: ["level", "reasons"],
              properties: {
                level: { type: "string", enum: ["LOW", "MEDIUM", "HIGH"] },
                reasons: { type: "array", items: { type: "string" } }
              }
            },
            alert_summary: {
              type: "object",
              required: ["open_count", "high_or_above_count"],
              properties: {
                open_count: { type: "integer", minimum: 0 },
                high_or_above_count: { type: "integer", minimum: 0 }
              }
            },
            pending_acceptance_summary: {
              type: "object",
              required: ["pending_acceptance_count", "invalid_execution_count"],
              properties: {
                pending_acceptance_count: { type: "integer", minimum: 0 },
                invalid_execution_count: { type: "integer", minimum: 0 }
              }
            },
            latest_operation: {
              type: "object",
              required: ["happened_at", "action_type", "status"],
              properties: {
                happened_at: { type: "string", format: "date-time", nullable: true },
                action_type: { type: "string", nullable: true },
                status: { type: "string", nullable: true }
              }
            },
            cost_summary: {
              type: "object",
              required: ["estimated_total", "actual_total"],
              properties: {
                estimated_total: { type: "number" },
                actual_total: { type: "number" }
              }
            },
            telemetry: {
              type: "object",
              required: ["last_telemetry_at", "device_offline"],
              properties: {
                last_telemetry_at: { type: "string", format: "date-time", nullable: true },
                device_offline: { type: "boolean" }
              }
            }
          }
        },
        FieldPortfolioListResponseV1: {
          type: "object",
          required: ["ok", "count", "items", "summary"],
          properties: {
            ok: { type: "boolean" },
            count: { type: "integer", minimum: 0 },
            items: {
              type: "array",
              items: { '$ref': "#/components/schemas/FieldPortfolioItemV1" }
            },
            summary: {
              type: "object",
              required: [
                "total_fields",
                "by_risk",
                "total_open_alerts",
                "total_pending_acceptance",
                "total_invalid_execution",
                "total_estimated_cost",
                "total_actual_cost",
                "offline_fields"
              ],
              properties: {
                total_fields: { type: "integer", minimum: 0 },
                by_risk: {
                  type: "object",
                  required: ["low", "medium", "high"],
                  properties: {
                    low: { type: "integer", minimum: 0 },
                    medium: { type: "integer", minimum: 0 },
                    high: { type: "integer", minimum: 0 }
                  }
                },
                total_open_alerts: { type: "integer", minimum: 0 },
                total_pending_acceptance: { type: "integer", minimum: 0 },
                total_invalid_execution: { type: "integer", minimum: 0 },
                total_estimated_cost: { type: "number" },
                total_actual_cost: { type: "number" },
                offline_fields: { type: "integer", minimum: 0 }
              }
            }
          }
        },
        FieldPortfolioSummaryResponseV1: {
          type: "object",
          required: ["ok", "summary"],
          properties: {
            ok: { type: "boolean" },
            summary: {
              type: "object",
              required: [
                "total_fields",
                "by_risk",
                "total_open_alerts",
                "total_pending_acceptance",
                "total_invalid_execution",
                "total_estimated_cost",
                "total_actual_cost",
                "offline_fields"
              ],
              properties: {
                total_fields: { type: "integer", minimum: 0 },
                by_risk: {
                  type: "object",
                  required: ["low", "medium", "high"],
                  properties: {
                    low: { type: "integer", minimum: 0 },
                    medium: { type: "integer", minimum: 0 },
                    high: { type: "integer", minimum: 0 }
                  }
                },
                total_open_alerts: { type: "integer", minimum: 0 },
                total_pending_acceptance: { type: "integer", minimum: 0 },
                total_invalid_execution: { type: "integer", minimum: 0 },
                total_estimated_cost: { type: "number" },
                total_actual_cost: { type: "number" },
                offline_fields: { type: "integer", minimum: 0 }
              }
            }
          }
        },
        FieldTagItemV1: {
          type: "object",
          required: ["tag", "created_at", "created_by"],
          properties: {
            tag: { type: "string" },
            created_at: { type: "string", format: "date-time", nullable: true },
            created_by: { type: "string", nullable: true }
          }
        },
        FieldTagsResponseV1: {
          type: "object",
          required: ["ok", "field_id"],
          properties: {
            ok: { type: "boolean" },
            field_id: { type: "string" },
            count: { type: "integer", minimum: 0 },
            items: { type: "array", items: { '$ref': "#/components/schemas/FieldTagItemV1" } },
            tag: { type: "string", nullable: true }
          }
        },
        AlertAckRequestV1: {
          type: "object",
          properties: {
            note: { type: "string", description: "Optional operator note for ack action." }
          }
        },
        AlertResolveRequestV1: {
          type: "object",
          properties: {
            note: { type: "string", description: "Optional operator note for resolve action." },
            linked_operation_id: { type: "string", description: "Optional linked operation id for operation_workflow_v1 upsert and alert owner/note sync." },
            operation_id: { type: "string", description: "Alias of linked_operation_id for compatibility." },
            assignee_actor_id: { type: "string", description: "Optional owner actor id; when linked_operation_id is provided it will be stored into operation_workflow_v1." },
            assignee_name: { type: "string", description: "Optional owner name; when linked_operation_id is provided it will be stored into operation_workflow_v1." }
          }
        },
        AlertAckResponseV1: {
          type: "object",
          required: ["ok", "alert_id", "status", "acted_at"],
          properties: {
            ok: { type: "boolean" },
            alert_id: { type: "string" },
            status: { type: "string", enum: ["ACKED"] },
            acted_at: { type: "integer", format: "int64" }
          }
        },
        AlertResolveResponseV1: {
          type: "object",
          required: ["ok", "alert_id", "status", "acted_at"],
          properties: {
            ok: { type: "boolean" },
            alert_id: { type: "string" },
            status: { type: "string", enum: ["OPEN", "ACKED", "CLOSED"] },
            acted_at: { type: "integer", format: "int64" },
            note: { type: "string" }
          }
        },
        DeviceSimulatorStartRequest: {
          type: "object",
          description: "Start simulator runner for a device. profile_code is reserved for profile selection and currently optional.",
          properties: {
            interval_ms: {
              type: "integer",
              minimum: 1000,
              maximum: 60000,
              default: 5000,
              description: "Simulation tick interval in milliseconds. Server clamps into [1000, 60000]."
            },
            profile_code: {
              type: "string",
              description: "Optional simulator profile code (reserved for compatibility / rollout)."
            }
          }
        },
        DeviceSimulatorLegacyRequest: {
          type: "object",
          required: ["device_id"],
          properties: {
            device_id: { type: "string" },
            interval_ms: {
              type: "integer",
              minimum: 1000,
              maximum: 60000,
              default: 5000
            },
            profile_code: { type: "string" }
          }
        },
        DeviceSimulatorStatusResponse: {
          type: "object",
          required: ["ok", "tenant_id", "device_id", "key", "running"],
          properties: {
            ok: { type: "boolean" },
            tenant_id: { type: "string" },
            device_id: { type: "string" },
            key: { type: "string" },
            running: { type: "boolean" },
            already_running: { type: "boolean" },
            already_stopped: { type: "boolean" },
            started_ts_ms: { type: "integer", format: "int64" },
            interval_ms: { type: "integer" },
            last_tick_ts_ms: { type: "integer", format: "int64", nullable: true },
            seq: { type: "integer" },
            deprecated: { type: "boolean" },
            replacement: { type: "string" }
          }
        },
        SkillRunV1: {
          type: "object",
          required: [
            "skill_run_id",
            "skill_id",
            "category",
            "status",
            "started_at_ts_ms",
            "finished_at_ts_ms",
            "target",
            "input_digest",
            "output_digest",
            "explanation_codes"
          ],
          properties: {
            skill_run_id: { type: "string" },
            skill_id: { type: "string" },
            category: { type: "string", enum: ["sensing", "agronomy", "device", "acceptance"] },
            status: { type: "string", enum: ["success", "failed"] },
            recommendation_id: { type: "string", nullable: true },
            prescription_id: { type: "string", nullable: true },
            task_id: { type: "string", nullable: true },
            operation_id: { type: "string", nullable: true },
            field_id: { type: "string", nullable: true },
            device_id: { type: "string", nullable: true },
            trigger_stage: { type: "string", enum: ["recommendation", "prescription", "execution", "acceptance", "roi", "other"], nullable: true },
            started_at_ts_ms: { type: "integer", format: "int64", description: "Unix epoch timestamp in milliseconds." },
            finished_at_ts_ms: { type: "integer", format: "int64", description: "Unix epoch timestamp in milliseconds." },
            target: {
              type: "object",
              properties: {
                field_id: { type: "string" },
                device_id: { type: "string" }
              },
              additionalProperties: false
            },
            input_digest: { type: "string" },
            output_digest: { type: "string" },
            explanation_codes: { type: "array", items: { type: "string" }, description: "Stable explanation code list; empty array when absent." }
          }
        },
        SkillRunListV1Response: {
          type: "object",
          required: ["ok", "limit", "items"],
          properties: {
            ok: { type: "boolean" },
            limit: { type: "integer", minimum: 1, maximum: 200 },
            items: {
              type: "array",
              items: { '$ref': "#/components/schemas/SkillRunV1" }
            }
          }
        },
        OperationReportV1: {
          type: "object",
          required: ["type", "version", "generated_at", "approval", "why", "diagnostic_inputs", "operation_title", "customer_title", "identifiers", "prescription", "as_executed", "as_applied", "execution", "acceptance", "evidence", "cost", "sla", "field_memory", "risk", "roi_ledger", "workflow", "evidence_pack_summary"],
          properties: {
            type: { type: "string", enum: ["operation_report_v1"] },
            version: { type: "string", enum: ["v1"] },
            generated_at: { type: "string", format: "date-time" },
            approval: {
              type: "object",
              required: ["status", "actor_id", "actor_name", "generated_at", "approved_at", "note"],
              properties: {
                status: { type: "string", nullable: true },
                actor_id: { type: "string", nullable: true },
                actor_name: { type: "string", nullable: true },
                generated_at: { type: "string", format: "date-time", nullable: true },
                approved_at: { type: "string", format: "date-time", nullable: true },
                note: { type: "string", nullable: true }
              }
            },
            why: {
              type: "object",
              required: ["explain_human", "objective_text"],
              properties: {
                explain_human: { type: "string", nullable: true },
                objective_text: { type: "string", nullable: true }
              }
            },
            diagnostic_inputs: {
              type: "object",
              required: ["field_id", "devices", "observations", "diagnosis"],
              properties: {
                field_id: { type: "string", nullable: true },
                devices: {
                  type: "array",
                  items: {
                    type: "object",
                    required: ["device_id", "display_name", "capability", "metric", "value", "unit"],
                    properties: {
                      device_id: { type: "string" },
                      display_name: { type: "string", nullable: true },
                      capability: { type: "string", nullable: true },
                      metric: { type: "string", nullable: true },
                      value: { type: "number", nullable: true },
                      unit: { type: "string", nullable: true },
                    },
                    additionalProperties: true,
                  },
                },
                observations: {
                  type: "array",
                  items: {
                    type: "object",
                    required: ["metric", "label", "value", "unit", "role"],
                    properties: {
                      metric: { type: "string" },
                      label: { type: "string" },
                      value: { type: "number", nullable: true },
                      unit: { type: "string", nullable: true },
                      role: { type: "string", enum: ["diagnosis_input"] },
                    },
                    additionalProperties: true,
                  },
                },
                diagnosis: { type: "object", required: ["human"], properties: { human: { type: "string", nullable: true } }, additionalProperties: true },
              },
              additionalProperties: true,
            },
            operation_title: { type: "string", nullable: true },
            customer_title: { type: "string", nullable: true },
            identifiers: {
              type: "object",
              required: ["tenant_id", "project_id", "group_id", "field_id", "operation_plan_id", "operation_id", "recommendation_id", "act_task_id", "receipt_id"],
              properties: {
                tenant_id: { type: "string" },
                project_id: { type: "string" },
                group_id: { type: "string" },
                field_id: { type: "string", nullable: true },
                operation_plan_id: { type: "string" },
                operation_id: { type: "string" },
                recommendation_id: { type: "string", nullable: true },
                act_task_id: { type: "string", nullable: true },
                receipt_id: { type: "string", nullable: true }
              }
            },
            prescription: {
              type: "object",
              nullable: true,
              required: ["prescription_id", "amount", "unit", "operation_type"],
              properties: {
                prescription_id: { type: "string", nullable: true },
                amount: { type: "number", nullable: true },
                unit: { type: "string", nullable: true },
                operation_type: { type: "string", nullable: true },
              },
              additionalProperties: true,
            },
            as_executed: {
              type: "object",
              required: ["operation_id", "execution_mode", "started_at", "finished_at", "actual_params", "receipt_id", "device_id", "operator_id", "deviation_summary"],
              properties: {
                as_executed_id: { type: "string", nullable: true },
                planned_amount: { type: "number", nullable: true },
                executed_amount: { type: "number", nullable: true },
                unit: { type: "string", nullable: true },
                deviation: { type: "number", nullable: true },
                status: { type: "string", nullable: true },
                operation_id: { type: "string" },
                execution_mode: { type: "string", enum: ["DEVICE", "HUMAN"] },
                started_at: { type: "string", format: "date-time", nullable: true },
                finished_at: { type: "string", format: "date-time", nullable: true },
                actual_params: { type: "object", additionalProperties: true },
                receipt_id: { type: "string", nullable: true },
                device_id: { type: "string", nullable: true },
                operator_id: { type: "string", nullable: true },
                deviation_summary: { type: "string", nullable: true }
              }
            },
            as_applied: {
              type: "object",
              required: ["operation_id", "coverage_status", "coverage_geojson", "planned_geojson", "applied_amount_summary", "planned_vs_actual_deviation", "evidence_ref"],
              properties: {
                coverage_percent: { type: "number", nullable: true },
                field_id: { type: "string", nullable: true },
                operation_id: { type: "string" },
                coverage_status: { type: "string", enum: ["AVAILABLE", "MISSING", "NOT_APPLICABLE"] },
                coverage_geojson: { type: "object", nullable: true, additionalProperties: true },
                planned_geojson: { type: "object", nullable: true, additionalProperties: true },
                applied_amount_summary: { type: "string", nullable: true },
                planned_vs_actual_deviation: { type: "string", nullable: true },
                evidence_ref: { type: "string", nullable: true }
              }
            },
            execution: {
              type: "object",
              required: ["final_status", "invalid_execution", "invalid_reason", "dispatched_at", "execution_started_at", "execution_finished_at", "response_time_ms"],
              properties: {
                final_status: { type: "string" },
                invalid_execution: { type: "boolean" },
                invalid_reason: { type: "string", nullable: true },
                dispatched_at: { type: "string", format: "date-time", nullable: true },
                execution_started_at: { type: "string", format: "date-time", nullable: true },
                execution_finished_at: { type: "string", format: "date-time", nullable: true },
                response_time_ms: { type: "number", nullable: true }
              }
            },
            acceptance: {
              type: "object",
              required: ["status", "verdict", "missing_evidence", "missing_items", "generated_at"],
              properties: {
                status: { type: "string", enum: ["PASS", "FAIL", "PENDING", "NOT_AVAILABLE"] },
                verdict: { type: "string", nullable: true },
                missing_evidence: { type: "boolean" },
                missing_items: { type: "array", items: { type: "string" } },
                generated_at: { type: "string", format: "date-time", nullable: true }
              }
            },
            evidence: {
              type: "object",
              required: ["artifacts_count", "logs_count", "media_count", "metrics_count", "receipt_present", "acceptance_present"],
              properties: {
                artifacts_count: { type: "integer" },
                logs_count: { type: "integer" },
                media_count: { type: "integer" },
                metrics_count: { type: "integer" },
                receipt_present: { type: "boolean" },
                acceptance_present: { type: "boolean" }
              }
            },
            evidence_pack_summary: { '$ref': "#/components/schemas/EvidencePackSummaryV1" },
            cost: {
              type: "object",
              required: ["estimated_total"],
              properties: {
                estimated_total: { type: "number" },
                actual_total: { type: "number" },
                actual_water_cost: { type: "number" },
                actual_electric_cost: { type: "number" },
                actual_chemical_cost: { type: "number" },
                estimated_water_cost: { type: "number" },
                estimated_electric_cost: { type: "number" },
                estimated_chemical_cost: { type: "number" }
              }
            },
            sla: {
              type: "object",
              required: [
                "dispatch_latency_quality",
                "execution_duration_quality",
                "acceptance_latency_quality",
                "execution_success",
                "acceptance_pass",
                "response_time_ms",
                "invalid_reasons",
                "pending_acceptance_elapsed_ms",
                "pending_acceptance_over_30m"
              ],
              properties: {
                dispatch_latency_quality: { type: "string", enum: ["VALID", "MISSING_DATA", "INVALID_ORDER"] },
                execution_duration_quality: { type: "string", enum: ["VALID", "MISSING_DATA", "INVALID_ORDER"] },
                acceptance_latency_quality: { type: "string", enum: ["VALID", "MISSING_DATA", "INVALID_ORDER"] },
                execution_success: { type: "boolean" },
                acceptance_pass: { type: "boolean" },
                response_time_ms: { type: "number", nullable: true },
                dispatch_latency_ms: { type: "number", nullable: true },
                execution_duration_ms: { type: "number", nullable: true },
                acceptance_latency_ms: { type: "number", nullable: true },
                invalid_reasons: {
                  type: "array",
                  items: {
                    type: "string",
                    enum: [
                      "dispatch_latency_missing_start",
                      "dispatch_latency_missing_end",
                      "dispatch_latency_negative_duration",
                      "execution_duration_missing_start",
                      "execution_duration_missing_end",
                      "execution_duration_negative_duration",
                      "acceptance_latency_missing_start",
                      "acceptance_latency_missing_end",
                      "acceptance_latency_negative_duration"
                    ]
                  }
                },
                pending_acceptance_elapsed_ms: { type: "number", nullable: true },
                pending_acceptance_over_30m: { type: "boolean" }
              }
            },
            field_memory: {
              type: "object",
              required: ["field_response_memory", "device_reliability_memory", "skill_performance_memory"],
              properties: {
                field_response_memory: { type: "array", items: { "$ref": "#/components/schemas/FieldMemorySummaryItemV1" } },
                device_reliability_memory: { type: "array", items: { "$ref": "#/components/schemas/FieldMemorySummaryItemV1" } },
                skill_performance_memory: { type: "array", items: { "$ref": "#/components/schemas/FieldMemorySummaryItemV1" } }
              }
            },
            risk: {
              type: "object",
              required: ["level", "reasons"],
              properties: {
                level: { type: "string", enum: ["LOW", "MEDIUM", "HIGH"] },
                reasons: { type: "array", items: { type: "string" } }
              }
            },

            roi_ledger: {
              type: "object",
              required: ["water_saved", "labor_saved", "early_warning_lead_time", "first_pass_acceptance_rate", "low_confidence_items"],
              properties: {
                water_saved: { type: "array", items: ref("RoiLedgerSummary") },
                labor_saved: { type: "array", items: ref("RoiLedgerSummary") },
                early_warning_lead_time: { type: "array", items: ref("RoiLedgerSummary") },
                first_pass_acceptance_rate: { type: "array", items: ref("RoiLedgerSummary") },
                low_confidence_items: { type: "array", items: ref("RoiLedgerSummary") }
              }
            },
            workflow: {
              type: "object",
              required: ["owner_actor_id", "owner_name", "last_note", "updated_at", "updated_by"],
              properties: {
                owner_actor_id: { type: "string", nullable: true },
                owner_name: { type: "string", nullable: true },
                last_note: { type: "string", nullable: true },
                updated_at: { type: "string", format: "date-time", nullable: true },
                updated_by: { type: "string", nullable: true }
              }
            }
          }
        },
        OperationReportSingleResponse: {
          type: "object",
          required: ["ok", "operation_report_v1"],
          properties: {
            ok: { type: "boolean" },
            operation_report_v1: { '$ref': "#/components/schemas/OperationReportV1" }
          }
        },
        OperationReportFieldListResponse: {
          type: "object",
          required: ["ok", "items"],
          properties: {
            ok: { type: "boolean" },
            items: { type: "array", items: { '$ref': "#/components/schemas/OperationReportV1" } }
          }
        },
        CustomerDashboardAggregateResponse: {
          type: "object",
          required: ["ok", "aggregate"],
          properties: {
            ok: { type: "boolean" },
            aggregate: {
              type: "object",
              required: ["fields", "top_risk_fields", "recent_operations", "risk_summary", "period_summary", "pending_actions_summary", "device_summary"],
              properties: {
                fields: {
                  type: "object",
                  required: ["total", "healthy", "at_risk"],
                  properties: {
                    total: { type: "integer" },
                    healthy: { type: "integer" },
                    at_risk: { type: "integer" }
                  }
                },
                top_risk_fields: {
                  type: "array",
                  items: {
                    type: "object",
                    required: ["field_id", "field_name", "risk_level", "risk_reasons", "open_alerts_count", "pending_acceptance_count", "last_operation_at"],
                    properties: {
                      field_id: { type: "string" },
                      field_name: { type: "string", nullable: true },
                      risk_level: { type: "string", enum: ["LOW", "MEDIUM", "HIGH"] },
                      risk_reasons: { type: "array", items: { type: "string" } },
                      open_alerts_count: { type: "integer" },
                      pending_acceptance_count: { type: "integer" },
                      last_operation_at: { type: "string", format: "date-time", nullable: true }
                    }
                  }
                },
                recent_operations: {
                  type: "array",
                  items: {
                    type: "object",                    
                    required: ["operation_id", "operation_plan_id", "field_id", "field_name", "title", "customer_title", "executed_at", "final_status", "acceptance_status", "risk_level", "risk_reasons", "estimated_total_cost", "execution_duration_ms"],
                    properties: {
                      operation_id: { type: "string" },
                      operation_plan_id: { type: "string" },
                      field_id: { type: "string" },
                      field_name: { type: "string", nullable: true },
                      title: { type: "string", nullable: true },
                      customer_title: { type: "string", nullable: true },
                      executed_at: { type: "string", format: "date-time", nullable: true },
                      final_status: { type: "string" },
                      acceptance_status: { type: "string", nullable: true },
                      risk_level: { type: "string", enum: ["LOW", "MEDIUM", "HIGH"] },
                      risk_reasons: { type: "array", items: { type: "string" } },
                      estimated_total_cost: { type: "number" },
                      execution_duration_ms: { type: "number", nullable: true }
                    }
                  }
                },
                risk_summary: {
                  type: "object",
                  required: ["level", "top_reasons"],
                  properties: {
                    level: { type: "string", enum: ["LOW", "MEDIUM", "HIGH"] },
                    top_reasons: { type: "array", items: { type: "string" } }
                  }
                },
                period_summary: {
                  type: "object",
                  required: ["total_operations", "estimated_total_cost", "actual_total_cost", "avg_sla_ms"],
                  properties: {
                    total_operations: { type: "integer" },
                    estimated_total_cost: { type: "number" },
                    actual_total_cost: { type: "number" },
                    avg_sla_ms: { type: "number", nullable: true }
                  }
                },
                pending_actions_summary: {
                  type: "object",
                  required: ["total_open_alerts", "unassigned_alerts", "in_progress_alerts", "sla_breached_alerts", "closed_today_alerts", "pending_acceptance"],
                  properties: {
                    total_open_alerts: { type: "integer" },
                    unassigned_alerts: { type: "integer" },
                    in_progress_alerts: { type: "integer" },
                    sla_breached_alerts: { type: "integer" },
                    closed_today_alerts: { type: "integer" },
                    pending_acceptance: { type: "integer" }
                  }
                },
                device_summary: {
                  type: "object",
                  required: ["offline_fields", "total_devices", "offline_devices"],
                  properties: {
                    offline_fields: { type: "integer" },
                    total_devices: { type: "integer" },
                    offline_devices: { type: "integer" }
                  }
                }
              },
              additionalProperties: false
            }
          },
          additionalProperties: false
        },
        FieldMemoryV1: {
          type: "object",
          required: ["memory_id", "tenant_id", "field_id", "memory_type", "metrics", "created_at"],
          properties: {
            memory_id: { type: "string" },
            tenant_id: { type: "string" },
            field_id: { type: "string" },
            operation_id: { type: "string", nullable: true },
            prescription_id: { type: "string", nullable: true },
            recommendation_id: { type: "string", nullable: true },
            memory_type: { type: "string", enum: ["operation_outcome", "execution_reliability", "skill_performance"] },
            summary: { type: "string", nullable: true },
            metrics: { type: "object", additionalProperties: true },
            skill_refs: {
              type: "array",
              nullable: true,
              items: {
                type: "object",
                required: ["skill_id"],
                properties: {
                  skill_id: { type: "string" },
                  skill_version: { type: "string", nullable: true },
                  skill_run_id: { type: "string", nullable: true },
                }
              }
            },
            evidence_refs: { type: "array", nullable: true, items: { type: "string" } },
            created_at: { type: "integer", format: "int64" },
          }
        },
        FieldMemoryListResponseV1: {
          type: "object",
          required: ["ok", "field_id", "items"],
          properties: {
            ok: { type: "boolean" },
            field_id: { type: "string" },
            items: { type: "array", items: { '$ref': "#/components/schemas/FieldMemoryV1" } }
          }
        },
        FieldMemorySummaryItemV1: {
          type: "object",
          required: ["memory_id","memory_type","metric_key","summary_text","evidence_refs","occurred_at"],
          properties: {
            memory_id: { type: "string" }, memory_type: { type: "string" }, metric_key: { type: "string" },
            before_value: { type: "number", nullable: true }, after_value: { type: "number", nullable: true },
            delta_value: { type: "number", nullable: true }, confidence: { type: "number", nullable: true },
            summary_text: { type: "string" }, evidence_refs: { type: "array", items: {} },
            skill_id: { type: "string", nullable: true }, skill_trace_ref: { type: "string", nullable: true },
            occurred_at: { type: "string", format: "date-time" }
          }
        },
        FieldMemorySummaryResponseV1: {
          type: "object",
          required: ["ok", "field_id", "limit", "recent", "summary"],
          properties: {
            ok: { type: "boolean" },
            field_id: { type: "string" },
            limit: { type: "integer" },
            recent: { type: "array", items: { '$ref': "#/components/schemas/FieldMemoryV1" } },
            summary: {
              type: "object",
              required: ["total", "success_rate", "execution_deviation_avg", "skill_success_rate"],
              properties: {
                total: { type: "integer" },
                success_rate: { type: "number", nullable: true },
                execution_deviation_avg: { type: "number", nullable: true },
                skill_success_rate: { type: "number", nullable: true },
              }
            }
          }
        },
        OperatorActionErrorCodeV1: {
          type: "string",
          enum: [
            "AUTH_MISSING",
            "FORBIDDEN",
            "ACTION_NOT_READY",
            "INVALID_STATE",
            "SELF_APPROVAL_BLOCKED",
            "TARGET_NOT_FOUND",
            "EVIDENCE_INSUFFICIENT",
            "AUDIT_WRITE_FAILED",
            "STATE_WRITE_FAILED"
          ]
        },
        OperatorActionResponseV1: {
          type: "object",
          required: ["ok", "action_id", "audit_id", "action_type", "target_type", "target_id", "status_before", "status_after", "permission", "message", "updated_at"],
          properties: {
            ok: { type: "boolean" },
            action_id: { type: "string" },
            audit_id: { type: "string" },
            action_type: { type: "string" },
            target_type: { type: "string" },
            target_id: { type: "string" },
            status_before: { type: "string", nullable: true },
            status_after: { type: "string", nullable: true },
            permission: {
              type: "object",
              required: ["allowed", "role", "reason"],
              properties: {
                allowed: { type: "boolean" },
                role: { type: "string", nullable: true },
                reason: { type: "string", nullable: true }
              },
              additionalProperties: false
            },
            message: { type: "string" },
            error_code: { "$ref": "#/components/schemas/OperatorActionErrorCodeV1" },
            updated_at: { type: "string", format: "date-time" }
          },
          additionalProperties: false
        },
        OperatorApprovalItemV1: {
          type: "object",
          required: ["approval_request_id", "request_id", "status", "title", "description", "risk_level", "self_approval_risk", "permission", "can_approve", "permission_reason"],
          properties: {
            approval_request_id: { type: "string" },
            request_id: { type: "string" },
            status: { type: "string", enum: ["PENDING", "APPROVED", "REJECTED", "RETURNED", "UNKNOWN"] },
            title: { type: "string" },
            description: { type: "string" },
            field_name: { type: "string", nullable: true },
            operation_name: { type: "string", nullable: true },
            operation_id: { type: "string", nullable: true },
            operation_plan_id: { type: "string", nullable: true },
            prescription_id: { type: "string", nullable: true },
            recommendation_id: { type: "string", nullable: true },
            risk_level: { type: "string", enum: ["HIGH", "MEDIUM", "LOW", "UNKNOWN"] },
            requested_by: { type: "string", nullable: true },
            requested_by_actor_id: { type: "string", nullable: true },
            approver_id: { type: "string", nullable: true },
            updated_at: { type: "string", format: "date-time", nullable: true },
            created_at: { type: "string", format: "date-time", nullable: true },
            self_approval_risk: { type: "boolean" },
            permission: {
              type: "object",
              required: ["allowed", "role", "reason"],
              properties: {
                allowed: { type: "boolean" },
                role: { type: "string", nullable: true },
                reason: { type: "string", nullable: true }
              },
              additionalProperties: false
            },
            can_approve: { type: "boolean" },
            permission_reason: { type: "string", nullable: true }
          },
          additionalProperties: false
        },
        OperatorApprovalsResponseV1: {
          type: "object",
          required: ["source", "dataScope", "generated_at", "items", "writeReady", "message"],
          properties: {
            source: { type: "string", enum: ["operator_approvals_api"] },
            dataScope: { type: "string", enum: ["OFFICIAL_OPERATOR_API"] },
            generated_at: { type: "string", format: "date-time" },
            items: { type: "array", items: { "$ref": "#/components/schemas/OperatorApprovalItemV1" } },
            writeReady: { type: "boolean" },
            message: { type: "string" }
          },
          additionalProperties: false
        },
        OperatorAcceptanceItemV1: {
          type: "object",
          required: ["operation_id", "operation_plan_id", "acceptance_status", "operation_state_status", "evidence_insufficient", "can_evaluate", "can_request_review", "permissions"],
          properties: {
            operation_id: { type: "string" },
            operation_plan_id: { type: "string", nullable: true },
            acceptance_id: { type: "string", nullable: true },
            field_id: { type: "string", nullable: true },
            field_name: { type: "string", nullable: true },
            operation_name: { type: "string", nullable: true },
            acceptance_status: { type: "string", enum: ["PENDING", "EVIDENCE_INSUFFICIENT", "FAILED", "REVIEW_REQUIRED", "PASSED", "UNKNOWN"] },
            operation_state_status: { type: "string", nullable: true },
            evidence_insufficient: { type: "boolean" },
            failure_reason: { type: "string", nullable: true },
            review_reason: { type: "string", nullable: true },
            acceptance_verdict: { type: "string", nullable: true },
            generated_at: { type: "string", format: "date-time", nullable: true },
            updated_at: { type: "string", format: "date-time", nullable: true },
            can_evaluate: { type: "boolean" },
            can_request_review: { type: "boolean" },
            permission_reason: { type: "string", nullable: true },
            permissions: {
              type: "object",
              required: ["can_evaluate", "can_request_review", "reason", "role"],
              properties: {
                can_evaluate: { type: "boolean" },
                can_request_review: { type: "boolean" },
                reason: { type: "string", nullable: true },
                role: { type: "string", nullable: true }
              },
              additionalProperties: false
            }
          },
          additionalProperties: false
        },
        OperatorAcceptanceWorklistResponseV1: {
          type: "object",
          required: ["source", "dataScope", "generated_at", "items", "writeReady", "message"],
          properties: {
            source: { type: "string", enum: ["operator_acceptance_api"] },
            dataScope: { type: "string", enum: ["OFFICIAL_OPERATOR_API"] },
            generated_at: { type: "string", format: "date-time" },
            items: { type: "array", items: { "$ref": "#/components/schemas/OperatorAcceptanceItemV1" } },
            writeReady: { type: "boolean" },
            message: { type: "string" }
          },
          additionalProperties: false
        },
        OperatorDispatchItemV1: {
          type: "object",
          required: ["task_id", "act_task_id", "status", "can_dispatch", "can_retry", "permissions"],
          properties: {
            task_id: { type: "string" },
            act_task_id: { type: "string" },
            receipt_id: { type: "string", nullable: true },
            operation_id: { type: "string", nullable: true },
            operation_plan_id: { type: "string", nullable: true },
            field_id: { type: "string", nullable: true },
            field_name: { type: "string", nullable: true },
            operation_name: { type: "string", nullable: true },
            status: { type: "string", enum: ["TASK_CREATED", "DISPATCH_PENDING", "DISPATCHED", "RETRY_DISPATCHED", "ACKED", "RECEIPT_PENDING", "EXECUTION_FAILED", "RECEIPT_RECEIVED", "COMPLETED", "UNKNOWN"] },
            execution_mode: { type: "string", nullable: true },
            task_created_at: { type: "string", format: "date-time", nullable: true },
            dispatch_requested_at: { type: "string", format: "date-time", nullable: true },
            dispatched_at: { type: "string", format: "date-time", nullable: true },
            acked_at: { type: "string", format: "date-time", nullable: true },
            receipt_received_at: { type: "string", format: "date-time", nullable: true },
            executor_text: { type: "string", nullable: true },
            failure_reason: { type: "string", nullable: true },
            can_dispatch: { type: "boolean" },
            can_retry: { type: "boolean" },
            permission_reason: { type: "string", nullable: true },
            permissions: {
              type: "object",
              required: ["can_dispatch", "can_retry", "reason", "role"],
              properties: {
                can_dispatch: { type: "boolean" },
                can_retry: { type: "boolean" },
                reason: { type: "string", nullable: true },
                role: { type: "string", nullable: true }
              },
              additionalProperties: false
            }
          },
          additionalProperties: false
        },
        OperatorDispatchWorklistResponseV1: {
          type: "object",
          required: ["source", "dataScope", "generated_at", "items", "writeReady", "message"],
          properties: {
            source: { type: "string", enum: ["operator_dispatch_api"] },
            dataScope: { type: "string", enum: ["OFFICIAL_OPERATOR_API"] },
            generated_at: { type: "string", format: "date-time" },
            items: { type: "array", items: { "$ref": "#/components/schemas/OperatorDispatchItemV1" } },
            writeReady: { type: "boolean" },
            message: { type: "string" }
          },
          additionalProperties: false
        },
        ManagementZoneV1: {
          type: "object",
          required: ["zone_id", "tenant_id", "project_id", "group_id", "field_id", "zone_type", "geometry", "risk_tags", "agronomy_tags", "source_refs", "created_at", "updated_at"],
          properties: {
            zone_id: { type: "string" },
            tenant_id: { type: "string" },
            project_id: { type: "string" },
            group_id: { type: "string" },
            field_id: { type: "string" },
            zone_name: { type: "string", nullable: true },
            zone_type: { type: "string", enum: ["IRRIGATION_ZONE", "INSPECTION_ZONE", "SAMPLING_ZONE", "MANAGEMENT_ZONE"] },
            geometry: { type: "object", additionalProperties: true },
            area_ha: { type: "number", nullable: true },
            risk_tags: { type: "array", items: { type: "string" } },
            agronomy_tags: { type: "array", items: { type: "string" } },
            source_refs: { type: "array", items: { type: "string" } },
            created_at: { type: "integer", format: "int64" },
            updated_at: { type: "integer", format: "int64" },
          }
        },
        ManagementZoneCreateRequest: {
          type: "object",
          required: ["tenant_id", "project_id", "group_id", "zone_id", "zone_type", "geometry"],
          properties: {
            tenant_id: { type: "string" },
            project_id: { type: "string" },
            group_id: { type: "string" },
            zone_id: { type: "string" },
            zone_name: { type: "string", nullable: true },
            zone_type: { type: "string", enum: ["IRRIGATION_ZONE", "INSPECTION_ZONE", "SAMPLING_ZONE", "MANAGEMENT_ZONE"] },
            geometry: { type: "object", additionalProperties: true },
            area_ha: { type: "number", nullable: true },
            risk_tags: { type: "array", items: { type: "string" } },
            agronomy_tags: { type: "array", items: { type: "string" } },
            source_refs: { type: "array", items: { type: "string" } },
          }
        },
        ManagementZoneListResponse: {
          type: "object",
          required: ["ok", "field_id", "items"],
          properties: {
            ok: { type: "boolean" },
            field_id: { type: "string" },
            items: { type: "array", items: { '$ref': "#/components/schemas/ManagementZoneV1" } },
          }
        },
        ManagementZoneReadResponse: {
          type: "object",
          required: ["ok", "zone"],
          properties: {
            ok: { type: "boolean" },
            zone: { '$ref': "#/components/schemas/ManagementZoneV1" },
          }
        }
      }
    },
    security: [
      { bearerAuth: [] }
    ],
    paths: {
      "/api/v1/auth/login": {
        post: {
          tags: ["auth"],
          summary: "Login via local allowlist or external IdP",
          requestBody: {
            required: false,
            content: {
              "application/json": {
                schema: { type: "object" }
              }
            }
          },
          responses: {
            "200": { description: "Login response returned successfully" }
          }
        }
      },
      "/api/v1/auth/logout": {
        post: {
          tags: ["auth"],
          summary: "Logout current session",
          responses: {
            "200": { description: "Logout response returned successfully" }
          }
        }
      },
      "/api/v1/auth/providers": {
        get: {
          tags: ["auth"],
          summary: "Read configured auth providers",
          responses: {
            "200": { description: "Provider info returned successfully" }
          }
        }
      },
      "/api/v1/auth/me": {
        get: {
          tags: ["auth"],
          summary: "Read current session and role info",
          responses: {
            "200": { description: "Session info returned successfully" }
          }
        }
      },
      "/api/v1/session/me": {
        get: {
          tags: ["auth"],
          summary: "Read current formalized session identity/role/scope context",
          responses: {
            "200": { description: "Formal session context returned successfully" }
          }
        }
      },
      "/api/v1/skill-runs": {
        get: {
          tags: ["operations"],
          summary: "List normalized skill runs (v1 taskbook enum mapping)",
          description: "Formal read index for skill runs. Runtime execution/write endpoints are under /api/v1/skill/* (execute/status/results).",
          parameters: [
            { name: "tenant_id", in: "query", required: false, schema: { type: "string" } },
            { name: "field_id", in: "query", required: false, schema: { type: "string" } },
            { name: "device_id", in: "query", required: false, schema: { type: "string" } },
            { name: "category", in: "query", required: false, schema: { type: "string", enum: ["sensing", "agronomy", "device", "acceptance"] } },
            { name: "status", in: "query", required: false, schema: { type: "string", enum: ["success", "failed"] } },
            { name: "limit", in: "query", required: false, schema: { type: "integer", minimum: 1, maximum: 200, default: 50 } }
          ],
          responses: {
            "200": {
              description: "Normalized skill run list",
              content: {
                "application/json": {
                  schema: { '$ref': "#/components/schemas/SkillRunListV1Response" }
                }
              }
            }
          }
        }
      },
      "/api/v1/devices/{id}/simulator/start": {
        post: {
          tags: ["devices"],
          summary: "Start simulator for a specific device",
          parameters: [
            { name: "id", in: "path", required: true, schema: { type: "string" }, description: "Target device id" }
          ],
          requestBody: {
            required: false,
            content: {
              "application/json": {
                schema: { '$ref': "#/components/schemas/DeviceSimulatorStartRequest" }
              }
            }
          },
          responses: {
            "200": {
              description: "Simulator started (or already running)",
              content: {
                "application/json": {
                  schema: { '$ref': "#/components/schemas/DeviceSimulatorStatusResponse" }
                }
              }
            },
            "400": { description: "Missing or invalid device id" },
            "404": { description: "Device not found under current tenant" }
          }
        }
      },
      "/api/v1/devices/{id}/simulator/stop": {
        post: {
          tags: ["devices"],
          summary: "Stop simulator for a specific device",
          parameters: [
            { name: "id", in: "path", required: true, schema: { type: "string" }, description: "Target device id" }
          ],
          responses: {
            "200": {
              description: "Simulator stopped (or already stopped)",
              content: {
                "application/json": {
                  schema: { '$ref': "#/components/schemas/DeviceSimulatorStatusResponse" }
                }
              }
            },
            "400": { description: "Missing or invalid device id" },
            "404": { description: "Device not found under current tenant" }
          }
        }
      },
      "/api/v1/devices/{id}/simulator/status": {
        get: {
          tags: ["devices"],
          summary: "Read simulator status for a specific device",
          parameters: [
            { name: "id", in: "path", required: true, schema: { type: "string" }, description: "Target device id" }
          ],
          responses: {
            "200": {
              description: "Simulator status returned",
              content: {
                "application/json": {
                  schema: { '$ref': "#/components/schemas/DeviceSimulatorStatusResponse" }
                }
              }
            },
            "400": { description: "Missing or invalid device id" },
            "404": { description: "Device not found under current tenant" }
          }
        }
      },
      "/api/v1/devices/simulator/statuses": {
        get: {
          tags: ["devices"],
          summary: "List simulator statuses across tenant-scoped devices",
          parameters: [
            { name: "limit", in: "query", required: false, schema: { type: "integer", minimum: 1, maximum: 500 }, description: "Max number of rows to return" },
            { name: "tenant_id", in: "query", required: false, schema: { type: "string" }, description: "Compatibility-only. Ignored; auth context is authoritative." },
            { name: "project_id", in: "query", required: false, schema: { type: "string" }, description: "Compatibility-only. Ignored; auth context is authoritative." },
            { name: "group_id", in: "query", required: false, schema: { type: "string" }, description: "Compatibility-only. Ignored; auth context is authoritative." }
          ],
          responses: {
            "200": {
              description: "Tenant-scoped simulator status list",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: {
                      ok: { type: "boolean" },
                      tenant_id: { type: "string" },
                      project_id: { type: ["string", "null"] },
                      group_id: { type: ["string", "null"] },
                      scope_source: { type: "string", enum: ["auth_context"] },
                      scope_query_ignored: { type: "boolean" },
                      items: {
                        type: "array",
                        items: {
                          type: "object",
                          properties: {
                            tenant_id: { type: "string" },
                            project_id: { type: ["string", "null"] },
                            group_id: { type: ["string", "null"] },
                            device_id: { type: "string" },
                            display_name: { type: ["string", "null"] },
                            device_mode: { type: ["string", "null"] },
                            key: { type: "string" },
                            running: { type: "boolean" },
                            status: { type: "string" },
                            started_ts_ms: { type: ["number", "null"] },
                            stopped_ts_ms: { type: ["number", "null"] },
                            interval_ms: { type: "number" },
                            last_tick_ts_ms: { type: ["number", "null"] },
                            last_error: { type: ["string", "null"] },
                            updated_ts_ms: { type: ["number", "null"] }
                          },
                          additionalProperties: false
                        }
                      }
                    },
                    required: ["ok", "tenant_id", "scope_source", "scope_query_ignored", "items"],
                    additionalProperties: false
                  }
                }
              }
            }
          }
        }
      },
      "/api/v1/simulator-runner/start": {
        post: {
          tags: ["devices"],
          summary: "[Deprecated] Start simulator via legacy runner endpoint",
          deprecated: true,
          description: "Deprecated. Replacement: POST /api/v1/devices/{id}/simulator/start",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { '$ref': "#/components/schemas/DeviceSimulatorLegacyRequest" }
              }
            }
          },
          responses: {
            "200": {
              description: "Legacy response with deprecated=true and replacement path",
              content: {
                "application/json": {
                  schema: { '$ref': "#/components/schemas/DeviceSimulatorStatusResponse" }
                }
              }
            }
          }
        }
      },
      "/api/v1/simulator-runner/stop": {
        post: {
          tags: ["devices"],
          summary: "[Deprecated] Stop simulator via legacy runner endpoint",
          deprecated: true,
          description: "Deprecated. Replacement: POST /api/v1/devices/{id}/simulator/stop",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["device_id"],
                  properties: {
                    device_id: { type: "string" }
                  }
                }
              }
            }
          },
          responses: {
            "200": {
              description: "Legacy response with deprecated=true and replacement path",
              content: {
                "application/json": {
                  schema: { '$ref': "#/components/schemas/DeviceSimulatorStatusResponse" }
                }
              }
            }
          }
        }
      },
      "/api/v1/simulator-runner/status": {
        get: {
          tags: ["devices"],
          summary: "[Deprecated] Read simulator status via legacy runner endpoint",
          deprecated: true,
          description: "Deprecated. Replacement: GET /api/v1/devices/{id}/simulator/status",
          parameters: [
            { name: "device_id", in: "query", required: true, schema: { type: "string" } }
          ],
          responses: {
            "200": {
              description: "Legacy response with deprecated=true and replacement path",
              content: {
                "application/json": {
                  schema: { '$ref': "#/components/schemas/DeviceSimulatorStatusResponse" }
                }
              }
            }
          }
        }
      },
      "/api/v1/fields": {
        get: {
          tags: ["fields"],
          summary: "Read field list",
          responses: {
            "200": { description: "Field list returned successfully" }
          }
        }
      },
      "/api/v1/irrigation-requirement-skill-inputs/{skill_input_id}": {
        get: {
          tags: ["operations"],
          summary: "Read formal irrigation requirement skill input artifact",
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: "skill_input_id", in: "path", required: true, schema: { type: "string" } },
            { name: "tenant_id", in: "query", required: false, schema: { type: "string" } },
            { name: "project_id", in: "query", required: false, schema: { type: "string" } },
            { name: "group_id", in: "query", required: false, schema: { type: "string" } }
          ],
          responses: {
            "200": {
              description: "Formal irrigation skill input artifact returned successfully",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    required: ["ok", "irrigation_requirement_skill_input_v1"],
                    properties: {
                      ok: { type: "boolean", enum: [true] },
                      irrigation_requirement_skill_input_v1: { type: "object", additionalProperties: true }
                    },
                    additionalProperties: false
                  }
                }
              }
            },
            "400": { description: "Missing skill input id" },
            "401": { description: "Unauthenticated" },
            "403": { description: "Forbidden" },
            "404": { description: "Not found" }
          }
        }
      },

      "/api/v1/field-memory": {
        get: {
          tags: ["fields"],
          summary: "Read latest field memories by field_id",
          parameters: [
            { name: "field_id", in: "query", required: true, schema: { type: "string" } },
            { name: "limit", in: "query", required: false, schema: { type: "integer", minimum: 1, maximum: 200, default: 50 } }
          ],
          responses: {
            "200": {
              description: "Field memory list returned successfully",
              content: {
                "application/json": {
                  schema: { '$ref': "#/components/schemas/FieldMemoryListResponseV1" }
                }
              }
            }
          }
        }
      },
      "/api/v1/field-memory/health": {
        get: {
          tags: ["fields"],
          summary: "Field memory module health",
          responses: {
            "200": {
              description: "Field memory module health status",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    required: ["ok", "table_ready", "module"],
                    properties: {
                      ok: { type: "boolean" },
                      table_ready: { type: "boolean" },
                      module: { type: "string" },
                    }
                  }
                }
              }
            }
          }
        }
      },

    "/api/v1/field-memory/from-acceptance": {
      post: {
        tags: ["operations"],
        summary: "Materialize formal field memory from Acceptance plus committed reviewed promotion proof",
        description: "Compatibility entrypoint. Acceptance is necessary provenance but never sufficient authority. The request must bind an exact field_memory_record_v1 whose P29 candidate and independent P30 reviewed promotion basis are verified fail-closed.",
        security: [{ bearerAuth: [] }],
        requestBody: { required: true, content: { "application/json": { schema: ref("FormalFieldMemoryFromAcceptanceRequest") } } },
        responses: {
          "200": jsonResponse(ref("FormalFieldMemoryFromAcceptanceResponse"), "Formal field memory materialized or reused after reviewed promotion proof"),
          "400": jsonResponse({ type: "object", required: ["ok", "error"], properties: { ok: { type: "boolean", enum: [false] }, error: { type: "string", enum: ["MISSING_OPERATION_PLAN_ID", "MISSING_ACCEPTANCE_ID", "MISSING_FIELD_MEMORY_RECORD_REF"] } }, additionalProperties: false }, "Missing required formal field memory input"),
          "404": jsonResponse({ type: "object", required: ["ok", "error"], properties: { ok: { type: "boolean", enum: [false] }, error: { type: "string", enum: ["ACCEPTANCE_NOT_FOUND", "FIELD_MEMORY_RECORD_NOT_FOUND", "FIELD_MEMORY_CANDIDATE_NOT_FOUND"] } }, additionalProperties: false }, "Required authority/provenance fact not found"),
          "409": jsonResponse({ type: "object", required: ["ok", "error"], properties: { ok: { type: "boolean", enum: [false] }, error: { type: "string" } }, additionalProperties: false }, "Promotion proof identity is ambiguous"),
          "422": jsonResponse({ type: "object", required: ["ok", "error"], properties: { ok: { type: "boolean", enum: [false] }, error: { type: "string" } }, additionalProperties: false }, "Acceptance/provenance/promotion gate rejected"),
          "500": jsonResponse({ type: "object", required: ["ok", "error"], properties: { ok: { type: "boolean", enum: [false] }, error: { type: "string", enum: ["INTERNAL_ERROR"] } }, additionalProperties: false }, "Internal error"),
        },
      },
    },
      "/api/v1/field-memory/summary": {
        get: {
          tags: ["fields"],
          summary: "Read field memory summary statistics by field_id",
          parameters: [
            { name: "field_id", in: "query", required: true, schema: { type: "string" } },
            { name: "limit", in: "query", required: false, schema: { type: "integer", minimum: 1, maximum: 200, default: 100 } }
          ],
          responses: {
            "200": {
              description: "Field memory summary returned successfully",
              content: {
                "application/json": {
                  schema: { '$ref': "#/components/schemas/FieldMemorySummaryResponseV1" }
                }
              }
            }
          }
        }
      },
      "/api/v1/operator/workbench": {
        get: {
          tags: ["operations"],
          summary: "Operator read-only facade: workbench",
          responses: {
            "200": { description: "Operator workbench read-only facade payload (approval write not ready)" },
            "401": { description: "Unauthenticated" },
            "403": { description: "Forbidden" }
          }
        }
      },
      "/api/v1/operator/dispatch": {
        get: {
          tags: ["operations"],
          summary: "Operator read-only facade: dispatch",
          responses: {
            "200": { description: "Operator dispatch read-only facade payload (alert ack/close and device revoke writes not ready)" },
            "401": { description: "Unauthenticated" },
            "403": { description: "Forbidden" }
          }
        }
      },
      "/api/v1/operator/dispatch/worklist": {
        get: {
          tags: ["operations"],
          summary: "Operator dispatch worklist",
          description: "返回 operator 派发工作队列。数据来源为后端 AO-ACT task 与 dispatch facts；前端不得自行推断可派发/可重试状态。",
          parameters: [
            { name: "limit", in: "query", required: false, schema: { type: "integer", minimum: 1 } }
          ],
          responses: {
            "200": {
              description: "Operator dispatch worklist payload",
              content: {
                "application/json": {
                  schema: { "$ref": "#/components/schemas/OperatorDispatchWorklistResponseV1" }
                }
              }
            },
            "401": { description: "Unauthenticated (AUTH_MISSING)" },
            "403": { description: "Forbidden (FORBIDDEN)" }
          }
        }
      },
      "/api/v1/operator/dispatch/{taskId}/dispatch": {
        post: {
          tags: ["operations"],
          summary: "Request task dispatch",
          parameters: [
            { name: "taskId", in: "path", required: true, schema: { type: "string" } }
          ],
          requestBody: {
            required: false,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    note: { type: "string" },
                    reason: { type: "string" }
                  },
                  additionalProperties: false
                }
              }
            }
          },
          responses: {
            "200": { description: "Operator action response", content: { "application/json": { schema: { "$ref": "#/components/schemas/OperatorActionResponseV1" } } } },
            "400": { description: "ACTION_NOT_READY", content: { "application/json": { schema: { "$ref": "#/components/schemas/OperatorActionResponseV1" } } } },
            "403": { description: "FORBIDDEN", content: { "application/json": { schema: { "$ref": "#/components/schemas/OperatorActionResponseV1" } } } },
            "404": { description: "TARGET_NOT_FOUND", content: { "application/json": { schema: { "$ref": "#/components/schemas/OperatorActionResponseV1" } } } },
            "409": { description: "INVALID_STATE", content: { "application/json": { schema: { "$ref": "#/components/schemas/OperatorActionResponseV1" } } } },
            "500": { description: "AUDIT_WRITE_FAILED or STATE_WRITE_FAILED", content: { "application/json": { schema: { "$ref": "#/components/schemas/OperatorActionResponseV1" } } } }
          }
        }
      },
      "/api/v1/operator/dispatch/{taskId}/retry": {
        post: {
          tags: ["operations"],
          summary: "Request task redispatch",
          parameters: [
            { name: "taskId", in: "path", required: true, schema: { type: "string" } }
          ],
          requestBody: {
            required: false,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    note: { type: "string" },
                    reason: { type: "string" }
                  },
                  additionalProperties: false
                }
              }
            }
          },
          responses: {
            "200": { description: "Operator action response", content: { "application/json": { schema: { "$ref": "#/components/schemas/OperatorActionResponseV1" } } } },
            "400": { description: "ACTION_NOT_READY", content: { "application/json": { schema: { "$ref": "#/components/schemas/OperatorActionResponseV1" } } } },
            "403": { description: "FORBIDDEN", content: { "application/json": { schema: { "$ref": "#/components/schemas/OperatorActionResponseV1" } } } },
            "404": { description: "TARGET_NOT_FOUND", content: { "application/json": { schema: { "$ref": "#/components/schemas/OperatorActionResponseV1" } } } },
            "409": { description: "INVALID_STATE", content: { "application/json": { schema: { "$ref": "#/components/schemas/OperatorActionResponseV1" } } } },
            "500": { description: "AUDIT_WRITE_FAILED or STATE_WRITE_FAILED", content: { "application/json": { schema: { "$ref": "#/components/schemas/OperatorActionResponseV1" } } } }
          }
        }
      },
      "/api/v1/operator/alerts/{alertId}/ack": {
        post: {
          tags: ["operations"],
          summary: "Operator ACK alert",
          parameters: [
            { name: "alertId", in: "path", required: true, schema: { type: "string" } }
          ],
          responses: {
            "200": { description: "Operator action response", content: { "application/json": { schema: { "$ref": "#/components/schemas/OperatorActionResponseV1" } } } },
            "403": { description: "FORBIDDEN", content: { "application/json": { schema: { "$ref": "#/components/schemas/OperatorActionResponseV1" } } } },
            "404": { description: "TARGET_NOT_FOUND", content: { "application/json": { schema: { "$ref": "#/components/schemas/OperatorActionResponseV1" } } } },
            "409": { description: "INVALID_STATE", content: { "application/json": { schema: { "$ref": "#/components/schemas/OperatorActionResponseV1" } } } }
          }
        }
      },
      "/api/v1/operator/alerts/{alertId}/close": {
        post: {
          tags: ["operations"],
          summary: "Operator close alert",
          parameters: [
            { name: "alertId", in: "path", required: true, schema: { type: "string" } }
          ],
          responses: {
            "200": { description: "Operator action response", content: { "application/json": { schema: { "$ref": "#/components/schemas/OperatorActionResponseV1" } } } },
            "403": { description: "FORBIDDEN", content: { "application/json": { schema: { "$ref": "#/components/schemas/OperatorActionResponseV1" } } } },
            "404": { description: "TARGET_NOT_FOUND", content: { "application/json": { schema: { "$ref": "#/components/schemas/OperatorActionResponseV1" } } } },
            "409": { description: "INVALID_STATE", content: { "application/json": { schema: { "$ref": "#/components/schemas/OperatorActionResponseV1" } } } }
          }
        }
      },
      "/api/v1/operator/acceptance": {
        get: {
          tags: ["acceptance"],
          summary: "Operator read-only facade: acceptance",
          responses: {
            "200": { description: "Operator acceptance read-only facade payload (acceptance evaluate write not ready)" },
            "401": { description: "Unauthenticated" },
            "403": { description: "Forbidden" }
          }
        }
      },
      "/api/v1/operator/evidence": {
        get: {
          tags: ["exports"],
          summary: "Operator read-only facade: evidence",
          responses: {
            "200": { description: "Operator evidence read-only facade payload (evidence export write not ready)" },
            "401": { description: "Unauthenticated" },
            "403": { description: "Forbidden" }
          }
        }
      },
      "/api/v1/operator/evidence/export-jobs": {
        post: {
          tags: ["exports"],
          summary: "Create operator evidence export job",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { "$ref": "#/components/schemas/EvidenceExportCreateRequest" }
              }
            }
          },
          responses: {
            "200": { description: "Evidence export job created successfully" },
            "400": { description: "Operation scope not ready or invalid export scope" },
            "403": { description: "FORBIDDEN" },
            "500": { description: "Evidence export job create failed" }
          }
        }
      },
      "/api/v1/operator/evidence/export-jobs/{jobId}": {
        get: {
          tags: ["exports"],
          summary: "Read operator evidence export job detail",
          parameters: [
            { name: "jobId", in: "path", required: true, schema: { type: "string" } }
          ],
          responses: {
            "200": { description: "Evidence export job detail returned successfully" },
            "403": { description: "FORBIDDEN" },
            "404": { description: "Export job not found" }
          }
        }
      },
      "/api/v1/operator/approvals": {
        get: {
          tags: ["operations"],
          summary: "Operator approvals list",
          responses: {
            "200": {
              description: "Operator approvals list payload",
              content: {
                "application/json": {
                  schema: { "$ref": "#/components/schemas/OperatorApprovalsResponseV1" }
                }
              }
            },
            "401": { description: "Unauthenticated (AUTH_MISSING)" },
            "403": { description: "Forbidden (FORBIDDEN)" }
          }
        }
      },
      "/api/v1/operator/approvals/{approvalRequestId}/approve": {
        post: {
          tags: ["operations"],
          summary: "Approve an approval request",
          parameters: [
            { name: "approvalRequestId", in: "path", required: true, schema: { type: "string" } }
          ],
          requestBody: {
            required: false,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    note: { type: "string" }
                  },
                  additionalProperties: false
                }
              }
            }
          },
          responses: {
            "200": { description: "Operator action response", content: { "application/json": { schema: { "$ref": "#/components/schemas/OperatorActionResponseV1" } } } },
            "400": { description: "ACTION_NOT_READY or INVALID_STATE", content: { "application/json": { schema: { "$ref": "#/components/schemas/OperatorActionResponseV1" } } } },
            "403": { description: "FORBIDDEN or SELF_APPROVAL_BLOCKED", content: { "application/json": { schema: { "$ref": "#/components/schemas/OperatorActionResponseV1" } } } },
            "404": { description: "TARGET_NOT_FOUND", content: { "application/json": { schema: { "$ref": "#/components/schemas/OperatorActionResponseV1" } } } },
            "500": { description: "AUDIT_WRITE_FAILED or STATE_WRITE_FAILED", content: { "application/json": { schema: { "$ref": "#/components/schemas/OperatorActionResponseV1" } } } }
          }
        }
      },
      "/api/v1/operator/approvals/{approvalRequestId}/reject": {
        post: {
          tags: ["operations"],
          summary: "Reject an approval request",
          parameters: [
            { name: "approvalRequestId", in: "path", required: true, schema: { type: "string" } }
          ],
          requestBody: {
            required: false,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    note: { type: "string" }
                  },
                  additionalProperties: false
                }
              }
            }
          },
          responses: {
            "200": { description: "Operator action response", content: { "application/json": { schema: { "$ref": "#/components/schemas/OperatorActionResponseV1" } } } },
            "400": { description: "ACTION_NOT_READY or INVALID_STATE", content: { "application/json": { schema: { "$ref": "#/components/schemas/OperatorActionResponseV1" } } } },
            "403": { description: "FORBIDDEN or SELF_APPROVAL_BLOCKED", content: { "application/json": { schema: { "$ref": "#/components/schemas/OperatorActionResponseV1" } } } },
            "404": { description: "TARGET_NOT_FOUND", content: { "application/json": { schema: { "$ref": "#/components/schemas/OperatorActionResponseV1" } } } },
            "500": { description: "AUDIT_WRITE_FAILED or STATE_WRITE_FAILED", content: { "application/json": { schema: { "$ref": "#/components/schemas/OperatorActionResponseV1" } } } }
          }
        }
      },
      "/api/v1/operator/approvals/{approvalRequestId}/return": {
        post: {
          tags: ["operations"],
          summary: "Return an approval request",
          parameters: [
            { name: "approvalRequestId", in: "path", required: true, schema: { type: "string" } }
          ],
          requestBody: {
            required: false,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    note: { type: "string" }
                  },
                  additionalProperties: false
                }
              }
            }
          },
          responses: {
            "200": { description: "Operator action response", content: { "application/json": { schema: { "$ref": "#/components/schemas/OperatorActionResponseV1" } } } },
            "400": { description: "ACTION_NOT_READY or INVALID_STATE", content: { "application/json": { schema: { "$ref": "#/components/schemas/OperatorActionResponseV1" } } } },
            "403": { description: "FORBIDDEN or SELF_APPROVAL_BLOCKED", content: { "application/json": { schema: { "$ref": "#/components/schemas/OperatorActionResponseV1" } } } },
            "404": { description: "TARGET_NOT_FOUND", content: { "application/json": { schema: { "$ref": "#/components/schemas/OperatorActionResponseV1" } } } },
            "500": { description: "AUDIT_WRITE_FAILED or STATE_WRITE_FAILED", content: { "application/json": { schema: { "$ref": "#/components/schemas/OperatorActionResponseV1" } } } }
          }
        }
      },
      "/api/v1/operator/acceptance/worklist": {
        get: {
          tags: ["acceptance"],
          summary: "Operator acceptance worklist",
          responses: {
            "200": {
              description: "Operator acceptance worklist payload",
              content: {
                "application/json": {
                  schema: { "$ref": "#/components/schemas/OperatorAcceptanceWorklistResponseV1" }
                }
              }
            },
            "401": { description: "Unauthenticated (AUTH_MISSING)" },
            "403": { description: "Forbidden (FORBIDDEN)" }
          }
        }
      },
      "/api/v1/operator/acceptance/{operationId}/evaluate": {
        post: {
          tags: ["acceptance"],
          summary: "Evaluate acceptance result for operation",
          parameters: [
            { name: "operationId", in: "path", required: true, schema: { type: "string" } }
          ],
          requestBody: {
            required: false,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    judge_result_ids: { type: "array", items: { type: "string" } },
                    execution_judge_id: { type: "string" },
                    note: { type: "string" }
                  },
                  additionalProperties: false
                }
              }
            }
          },
          responses: {
            "200": { description: "Operator action response", content: { "application/json": { schema: { "$ref": "#/components/schemas/OperatorActionResponseV1" } } } },
            "400": { description: "ACTION_NOT_READY or INVALID_STATE", content: { "application/json": { schema: { "$ref": "#/components/schemas/OperatorActionResponseV1" } } } },
            "403": { description: "FORBIDDEN", content: { "application/json": { schema: { "$ref": "#/components/schemas/OperatorActionResponseV1" } } } },
            "404": { description: "TARGET_NOT_FOUND", content: { "application/json": { schema: { "$ref": "#/components/schemas/OperatorActionResponseV1" } } } },
            "422": { description: "EVIDENCE_INSUFFICIENT", content: { "application/json": { schema: { "$ref": "#/components/schemas/OperatorActionResponseV1" } } } },
            "500": { description: "AUDIT_WRITE_FAILED or STATE_WRITE_FAILED", content: { "application/json": { schema: { "$ref": "#/components/schemas/OperatorActionResponseV1" } } } }
          }
        }
      },
      "/api/v1/operator/acceptance/{operationId}/request-review": {
        post: {
          tags: ["acceptance"],
          summary: "Request acceptance review for operation",
          parameters: [
            { name: "operationId", in: "path", required: true, schema: { type: "string" } }
          ],
          requestBody: {
            required: false,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    reason: { type: "string" },
                    note: { type: "string" }
                  },
                  additionalProperties: false
                }
              }
            }
          },
          responses: {
            "200": { description: "Operator action response", content: { "application/json": { schema: { "$ref": "#/components/schemas/OperatorActionResponseV1" } } } },
            "400": { description: "ACTION_NOT_READY or INVALID_STATE", content: { "application/json": { schema: { "$ref": "#/components/schemas/OperatorActionResponseV1" } } } },
            "403": { description: "FORBIDDEN", content: { "application/json": { schema: { "$ref": "#/components/schemas/OperatorActionResponseV1" } } } },
            "404": { description: "TARGET_NOT_FOUND", content: { "application/json": { schema: { "$ref": "#/components/schemas/OperatorActionResponseV1" } } } },
            "422": { description: "EVIDENCE_INSUFFICIENT", content: { "application/json": { schema: { "$ref": "#/components/schemas/OperatorActionResponseV1" } } } },
            "500": { description: "AUDIT_WRITE_FAILED or STATE_WRITE_FAILED", content: { "application/json": { schema: { "$ref": "#/components/schemas/OperatorActionResponseV1" } } } }
          }
        }
      },
      "/api/v1/evidence/export-jobs": {
        get: {
          tags: ["exports"],
          summary: "Evidence compatibility read-only facade: export jobs",
          responses: {
            "200": { description: "Evidence export-jobs read-only facade payload (evidence export write not ready)" },
            "401": { description: "Unauthenticated" },
            "403": { description: "Forbidden" }
          }
        }
      },
      "/api/v1/operator/devices-alerts": {
        get: {
          tags: ["operations"],
          summary: "Operator 已存在，只读 facade: devices-alerts",
          parameters: [
            { name: "limit", in: "query", required: false, schema: { type: "integer", minimum: 1, maximum: 300, default: 100 } },
            { name: "field_id", in: "query", required: false, schema: { type: "string" } },
            { name: "device_id", in: "query", required: false, schema: { type: "string" } },
            { name: "online_status", in: "query", required: false, schema: { type: "string", enum: ["ONLINE", "OFFLINE", "DELAYED", "UNKNOWN"] } }
          ],
          responses: {
            "200": { description: "Operator devices-alerts facade payload" }
          }
        }
      },
      "/api/v1/operator/field-memory": {
        get: {
          tags: ["operations"],
          summary: "Operator 已存在，只读 facade: field-memory (auth required)",
          parameters: [
            { name: "field_id", in: "query", required: false, schema: { type: "string" } },
            { name: "operation_id", in: "query", required: false, schema: { type: "string" } },
            { name: "memory_type", in: "query", required: false, schema: { type: "string" } }
          ],
          responses: {
            "200": { description: "Authenticated and authorized read payload" },
            "401": { description: "Legal auth status: unauthenticated/missing token (AUTH_MISSING)" },
            "403": { description: "Legal auth status: authenticated but missing scope (FORBIDDEN)" }
          }
        }
      },
      "/api/v1/operator/roi-ledger": {
        get: {
          tags: ["operations"],
          summary: "Operator 已存在，只读 facade: roi-ledger",
          parameters: [
            { name: "field_id", in: "query", required: false, schema: { type: "string" } },
            { name: "operation_id", in: "query", required: false, schema: { type: "string" } }
          ],
          responses: {
            "200": { description: "ROI ledger read payload (normalized evidence_ref; rows without evidence must not be MEASURED)" }
          }
        }
      },
      "/api/v1/operator/skill-traces": {
        get: {
          tags: ["operations"],
          summary: "Operator skill traces by operation",
          parameters: [
            { name: "operation_id", in: "query", required: true, schema: { type: "string" } },
            { name: "limit", in: "query", required: false, schema: { type: "integer", minimum: 1, maximum: 200, default: 50 } },
          ],
          responses: {
            "200": { description: "Operator skill traces read payload" },
            "400": { description: "MISSING_OPERATION_ID" },
          },
        },
      },
      "/api/v1/operator/skill-performance": {
        get: {
          tags: ["operations"],
          summary: "Operator skill performance view",
          parameters: [
            { name: "skill_id", in: "query", required: false, schema: { type: "string" } },
            { name: "field_id", in: "query", required: false, schema: { type: "string" } },
            { name: "operation_id", in: "query", required: false, schema: { type: "string" } },
            { name: "limit", in: "query", required: false, schema: { type: "integer", minimum: 1, maximum: 200, default: 100 } },
          ],
          responses: {
            "200": { description: "Operator skill performance payload" },
          },
        },
      },
      "/api/v1/operator/learning-closure": {
        get: {
          tags: ["operations"],
          summary: "Unified learning closure by operation",
          parameters: [
            { name: "operation_id", in: "query", required: true, schema: { type: "string" } },
          ],
          responses: {
            "200": { description: "Unified learning closure payload" },
            "400": { description: "MISSING_OPERATION_ID" },
          },
        },
      },
      "/api/v1/operator/evidence/by-operation/{operationId}": {
        get: {
          tags: ["operations"],
          summary: "Operator evidence by operation",
          parameters: [pathParam("operationId")],
          responses: {
            "200": { description: "Evidence list by operation" },
            "404": { description: "Operation/evidence not found" },
          },
        },
      },
      "/api/v1/operations/{operationId}/environment-context": {
        get: {
          tags: ["operations"],
          summary: "Operation environment context",
          parameters: [pathParam("operationId")],
          responses: {
            "200": { description: "Environment context payload" },
            "404": { description: "Operation not found" },
          },
        },
      },
      "/api/v1/fields/portfolio": {
        get: {
          tags: ["fields"],
          summary: "Read field portfolio list",
          parameters: [
            { name: "tenant_id", in: "query", required: false, schema: { type: "string" } },
            { name: "project_id", in: "query", required: false, schema: { type: "string" } },
            { name: "group_id", in: "query", required: false, schema: { type: "string" } },
            { name: "field_ids[]", in: "query", required: false, schema: { type: "array", items: { type: "string" } }, style: "form", explode: true },
            { name: "field_id", in: "query", required: false, schema: { type: "string" } },
            { name: "window_ms", in: "query", required: false, schema: { type: "integer", minimum: 60000 } },
            { name: "tags[]", in: "query", required: false, schema: { type: "array", items: { type: "string" } }, style: "form", explode: true },
            { name: "risk_levels[]", in: "query", required: false, schema: { type: "array", items: { type: "string", enum: ["LOW", "MEDIUM", "HIGH", "CRITICAL"] } }, style: "form", explode: true },
            { name: "has_open_alerts", in: "query", required: false, schema: { type: "boolean" } },
            { name: "has_pending_acceptance", in: "query", required: false, schema: { type: "boolean" } },
            { name: "query", in: "query", required: false, schema: { type: "string" } },
            { name: "sort_by", in: "query", required: false, schema: { type: "string", enum: ["risk", "open_alerts", "pending_acceptance", "last_operation_at", "cost", "updated_at", "field_name"] } },
            { name: "sort_order", in: "query", required: false, schema: { type: "string", enum: ["asc", "desc"] } },
            { name: "page", in: "query", required: false, schema: { type: "integer", minimum: 1, default: 1 } },
            { name: "page_size", in: "query", required: false, schema: { type: "integer", minimum: 1, maximum: 200, default: 20 } }
          ],
          responses: {
            "200": {
              description: "Field portfolio list returned successfully",
              content: {
                "application/json": {
                  schema: { '$ref': "#/components/schemas/FieldPortfolioListResponseV1" }
                }
              }
            }
          }
        }
      },
      "/api/v1/fields/portfolio/summary": {
        get: {
          tags: ["fields"],
          summary: "Read field portfolio summary",
          parameters: [
            { name: "tags[]", in: "query", required: false, schema: { type: "array", items: { type: "string" } }, style: "form", explode: true },
            { name: "risk_levels[]", in: "query", required: false, schema: { type: "array", items: { type: "string", enum: ["LOW", "MEDIUM", "HIGH", "CRITICAL"] } }, style: "form", explode: true },
            { name: "has_open_alerts", in: "query", required: false, schema: { type: "boolean" } }
          ],
          responses: {
            "200": {
              description: "Field portfolio summary returned successfully",
              content: {
                "application/json": {
                  schema: { '$ref': "#/components/schemas/FieldPortfolioSummaryResponseV1" }
                }
              }
            }
          }
        }
      },
      "/api/v1/fields/{field_id}": {
        put: {
          tags: ["fields"],
          summary: "Update field base info and optional polygon",
          parameters: [
            { name: "field_id", in: "path", required: true, schema: { type: "string" } }
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    name: { type: "string" },
                    area_ha: { type: "number" },
                    status: { type: "string" },
                    geojson: { type: "object" },
                    polygon_geojson: { type: "object" }
                  }
                }
              }
            }
          },
          responses: {
            "200": { description: "Field updated successfully" }
          }
        },
        get: {
          tags: ["fields"],
          summary: "Read field workbench detail",
          parameters: [
            { name: "field_id", in: "path", required: true, schema: { type: "string" } }
          ],
          responses: {
            "200": { description: "Field detail returned successfully" }
          }
        }
      },
      "/api/v1/fields/{field_id}/tags": {
        get: {
          tags: ["fields"],
          summary: "Read field tags",
          parameters: [
            { name: "field_id", in: "path", required: true, schema: { type: "string" } }
          ],
          responses: {
            "200": {
              description: "Field tags returned successfully",
              content: {
                "application/json": {
                  schema: { '$ref': "#/components/schemas/FieldTagsResponseV1" }
                }
              }
            }
          }
        },
        post: {
          tags: ["fields"],
          summary: "Add field tag",
          parameters: [
            { name: "field_id", in: "path", required: true, schema: { type: "string" } }
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["tag"],
                  properties: {
                    tag: { type: "string" }
                  }
                }
              }
            }
          },
          responses: {
            "200": {
              description: "Field tag operation completed successfully",
              content: {
                "application/json": {
                  schema: { '$ref': "#/components/schemas/FieldTagsResponseV1" }
                }
              }
            }
          }
        }
      },
      "/api/v1/fields/{field_id}/tags/{tag}": {
        delete: {
          tags: ["fields"],
          summary: "Delete field tag",
          parameters: [
            { name: "field_id", in: "path", required: true, schema: { type: "string" } },
            { name: "tag", in: "path", required: true, schema: { type: "string" } }
          ],
          responses: {
            "200": {
              description: "Field tag deleted successfully",
              content: {
                "application/json": {
                  schema: { '$ref': "#/components/schemas/FieldTagsResponseV1" }
                }
              }
            }
          }
        }
      },
      "/api/v1/fields/{field_id}/zones": {
        post: {
          tags: ["fields"],
          summary: "Create or upsert a management zone",
          parameters: [
            { name: "field_id", in: "path", required: true, schema: { type: "string" } }
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { '$ref': "#/components/schemas/ManagementZoneCreateRequest" }
              }
            }
          },
          responses: {
            "200": {
              description: "Management zone upserted successfully",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    required: ["ok", "zone"],
                    properties: {
                      ok: { type: "boolean" },
                      zone: {
                        type: "object",
                        required: ["zone_id", "tenant_id", "project_id", "group_id", "field_id", "zone_type"],
                        properties: {
                          zone_id: { type: "string" },
                          tenant_id: { type: "string" },
                          project_id: { type: "string" },
                          group_id: { type: "string" },
                          field_id: { type: "string" },
                          zone_type: { type: "string", enum: ["IRRIGATION_ZONE", "INSPECTION_ZONE", "SAMPLING_ZONE", "MANAGEMENT_ZONE"] },
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        },
        get: {
          tags: ["fields"],
          summary: "List management zones by field",
          parameters: [
            { name: "field_id", in: "path", required: true, schema: { type: "string" } },
            { name: "tenant_id", in: "query", required: true, schema: { type: "string" } },
            { name: "project_id", in: "query", required: true, schema: { type: "string" } },
            { name: "group_id", in: "query", required: true, schema: { type: "string" } }
          ],
          responses: {
            "200": {
              description: "Management zones list returned successfully",
              content: {
                "application/json": {
                  schema: { '$ref': "#/components/schemas/ManagementZoneListResponse" }
                }
              }
            }
          }
        }
      },
      "/api/v1/fields/{field_id}/zones/{zone_id}": {
        get: {
          tags: ["fields"],
          summary: "Read one management zone by field and zone id",
          parameters: [
            { name: "field_id", in: "path", required: true, schema: { type: "string" } },
            { name: "zone_id", in: "path", required: true, schema: { type: "string" } },
            { name: "tenant_id", in: "query", required: true, schema: { type: "string" } },
            { name: "project_id", in: "query", required: true, schema: { type: "string" } },
            { name: "group_id", in: "query", required: true, schema: { type: "string" } }
          ],
          responses: {
            "200": {
              description: "Management zone returned successfully",
              content: {
                "application/json": {
                  schema: { '$ref': "#/components/schemas/ManagementZoneReadResponse" }
                }
              }
            }
          }
        }
      },
      "/api/v1/device-observations/from-telemetry-facts": {
        post: {
          tags: ["telemetry"],
          summary: "Derive telemetry and device-observation projections from scoped telemetry facts",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["tenant_id", "project_id", "group_id", "operation_plan_id"],
                  properties: {
                    tenant_id: { type: "string" },
                    project_id: { type: "string" },
                    group_id: { type: "string" },
                    operation_plan_id: { type: "string" }
                  },
                  additionalProperties: false
                }
              }
            }
          },
          responses: {
            "200": {
              description: "Telemetry and device observations derived successfully",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    required: ["ok", "operation_plan_id", "source_fact_type", "derived"],
                    properties: {
                      ok: { type: "boolean" },
                      operation_plan_id: { type: "string" },
                      source_fact_type: { type: "string", enum: ["telemetry_observation_v1"] },
                      derived: {
                        type: "object",
                        required: ["telemetry_index_v1", "device_observation_index_v1"],
                        properties: {
                          telemetry_index_v1: { type: "integer" },
                          device_observation_index_v1: { type: "integer" }
                        },
                        additionalProperties: false
                      },
                      telemetry_count: { type: "integer" },
                      device_observation_count: { type: "integer" }
                    },
                    additionalProperties: true
                  }
                }
              }
            },
            "400": { description: "Missing tenant scope or operation plan id" },
            "404": { description: "Tenant scope or operation plan not found" }
          }
        }
      },
      "/api/v1/telemetry/latest": {
        get: {
          tags: ["telemetry"],
          summary: "Read latest device telemetry",
          parameters: [
            { name: "device_id", in: "query", required: true, schema: { type: "string" } }
          ],
          responses: {
            "200": { description: "Latest telemetry returned successfully" }
          }
        }
      },
      "/api/v1/telemetry/series": {
        get: {
          tags: ["telemetry"],
          summary: "Read telemetry series",
          parameters: [
            { name: "device_id", in: "query", required: true, schema: { type: "string" } },
            { name: "metric_key", in: "query", required: true, schema: { type: "string" } }
          ],
          responses: {
            "200": { description: "Telemetry series returned successfully" }
          }
        }
      },
      "/api/v1/alerts/rules": {
        post: {
          tags: ["alerts"],
          summary: "Create an alert rule",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { '$ref': "#/components/schemas/AlertRuleRequest" }
              }
            }
          },
          responses: {
            "200": { description: "Alert rule created successfully" }
          }
        },
        get: {
          tags: ["alerts"],
          summary: "Read alert rule list",
          responses: {
            "200": { description: "Alert rule list returned successfully" }
          }
        }
      },
      "/api/v1/alerts/events": {
        get: {
          tags: ["alerts"],
          summary: "Read alert event list",
          deprecated: true,
          responses: {
            "200": { description: "Alert event list returned successfully" }
          }
        }
      },
      "/api/v1/alerts": {
        get: {
          tags: ["alerts"],
          summary: "Read alert list",
          description: "Requires Bearer token with `alerts.read` scope.",
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: "field_ids", in: "query", required: false, schema: { type: "string" }, description: "Comma separated field ids or repeated field_ids[] query params." },
            { name: "severity", in: "query", required: false, schema: { type: "string" }, description: "Comma separated severities: LOW,MEDIUM,HIGH,CRITICAL." },
            { name: "status", in: "query", required: false, schema: { type: "string" }, description: "Comma separated statuses: OPEN,ACKED,CLOSED." },
            { name: "category", in: "query", required: false, schema: { type: "string" } },
            { name: "object_type", in: "query", required: false, schema: { type: "string", enum: ["OPERATION", "DEVICE", "FIELD", "SYSTEM"] } },
            { name: "object_id", in: "query", required: false, schema: { type: "string" } }
          ],
          responses: {
            "200": {
              description: "Alert list returned successfully",
              content: {
                "application/json": {
                  schema: { '$ref': "#/components/schemas/AlertListResponseV1" }
                }
              }
            }
          }
        }
      },
      "/api/v1/alerts/summary": {
        get: {
          tags: ["alerts"],
          summary: "Read alert summary",
          description: "Requires Bearer token with `alerts.read` scope.",
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: "field_ids", in: "query", required: false, schema: { type: "string" }, description: "Comma separated field ids or repeated field_ids[] query params." },
            { name: "severity", in: "query", required: false, schema: { type: "string", enum: ["LOW", "MEDIUM", "HIGH", "CRITICAL"] } },
            { name: "status", in: "query", required: false, schema: { type: "string", enum: ["OPEN", "ACKED", "CLOSED"] } },
            { name: "category", in: "query", required: false, schema: { type: "string" } }
          ],
          responses: {
            "200": {
              description: "Alert summary returned successfully",
              content: {
                "application/json": {
                  schema: { '$ref': "#/components/schemas/AlertSummaryResponseV1" }
                }
              }
            }
          }
        }
      },
      "/api/v1/alerts/{alert_id}/ack": {
        post: {
          tags: ["alerts"],
          summary: "Acknowledge an alert",
          description: "Requires Bearer token with `alerts.write` scope and alert write role.",
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: "alert_id", in: "path", required: true, schema: { type: "string" } }
          ],
          requestBody: {
            required: false,
            content: {
                "application/json": {
                schema: { '$ref': "#/components/schemas/AlertAckRequestV1" }
              }
            }
          },
          responses: {
            "200": {
              description: "Alert acknowledged successfully",
              content: {
                "application/json": {
                  schema: { '$ref': "#/components/schemas/AlertAckResponseV1" }
                }
              }
            }
          }
        }
      },
      "/api/v1/alerts/{alert_id}/resolve": {
        post: {
          tags: ["alerts"],
          summary: "Resolve an alert",
          description: "Requires Bearer token with `alerts.write` scope and alert write role. In workflow mode this transitions to `RESOLVED`.",
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: "alert_id", in: "path", required: true, schema: { type: "string" } }
          ],
          requestBody: {
            required: false,
            content: {
                "application/json": {
                schema: {
                  oneOf: [
                    { '$ref': "#/components/schemas/AlertResolveRequestV1" },
                    { '$ref': "#/components/schemas/AlertWorkflowWriteRequestV1" }
                  ]
                }
              }
            }
          },
          responses: {
            "200": {
              description: "Alert resolved successfully",
              content: {
                "application/json": {
                  schema: {
                    oneOf: [
                      { '$ref': "#/components/schemas/AlertResolveResponseV1" },
                      { '$ref': "#/components/schemas/AlertWorkflowWriteResponseV1" }
                    ]
                  }
                }
              }
            }
          }
        }
      },
      "/api/v1/alerts/events/{event_id}/ack": {
        post: {
          tags: ["alerts"],
          summary: "Acknowledge a legacy alert event",
          deprecated: true,
          parameters: [
            { name: "event_id", in: "path", required: true, schema: { type: "string" } }
          ],
          responses: {
            "200": { description: "Legacy endpoint acknowledged alert event" }
          }
        }
      },
      "/api/v1/alerts/events/{event_id}/close": {
        post: {
          tags: ["alerts"],
          summary: "Close a legacy alert event",
          deprecated: true,
          parameters: [
            { name: "event_id", in: "path", required: true, schema: { type: "string" } }
          ],
          responses: {
            "200": { description: "Legacy endpoint closed alert event" }
          }
        }
      },
      "/api/v1/alerts/notifications": {
        get: {
          tags: ["alerts"],
          summary: "Read alert notification records",
          description: "Requires Bearer token with `alerts.read` scope.",
          security: [{ bearerAuth: [] }],
          responses: {
            "200": { description: "Alert notification records returned successfully" }
          }
        }
      },
      "/api/v1/alerts/workboard": {
        get: {
          tags: ["alerts"],
          summary: "Read alert workboard list",
          description: "Requires Bearer token with `alerts.read` scope.",
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: "workflow_status", in: "query", required: false, schema: { type: "string" }, description: "Comma separated workflow statuses." },
            { name: "assignee_actor_id", in: "query", required: false, schema: { type: "string" }, description: "Comma separated assignee actor ids." },
            { name: "priority_min", in: "query", required: false, schema: { '$ref': "#/components/schemas/PriorityV1" } },
            { name: "priority_max", in: "query", required: false, schema: { '$ref': "#/components/schemas/PriorityV1" } },
            { name: "sla_breached", in: "query", required: false, schema: { type: "boolean" } }
          ],
          responses: {
            "200": {
              description: "Alert workboard list returned successfully",
              content: {
                "application/json": {
                  schema: { '$ref': "#/components/schemas/AlertWorkboardListResponseV1" }
                }
              }
            }
          }
        }
      },
      "/api/v1/alerts/{alert_id}/assign": {
        post: {
          tags: ["alerts"],
          summary: "Assign alert workflow",
          description: "Requires Bearer token with `alerts.write` scope and alert write role.",
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: "alert_id", in: "path", required: true, schema: { type: "string" } }
          ],
          requestBody: {
            required: false,
            content: {
              "application/json": {
                schema: { '$ref': "#/components/schemas/AlertWorkflowWriteRequestV1" }
              }
            }
          },
          responses: {
            "200": {
              description: "Alert assigned successfully",
              content: {
                "application/json": {
                  schema: { '$ref': "#/components/schemas/AlertWorkflowWriteResponseV1" }
                }
              }
            }
          }
        }
      },
      "/api/v1/alerts/{alert_id}/start": {
        post: {
          tags: ["alerts"],
          summary: "Start alert workflow",
          description: "Requires Bearer token with `alerts.write` scope and alert write role.",
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: "alert_id", in: "path", required: true, schema: { type: "string" } }
          ],
          requestBody: {
            required: false,
            content: {
              "application/json": {
                schema: { '$ref': "#/components/schemas/AlertWorkflowWriteRequestV1" }
              }
            }
          },
          responses: {
            "200": {
              description: "Alert workflow started successfully",
              content: {
                "application/json": {
                  schema: { '$ref': "#/components/schemas/AlertWorkflowWriteResponseV1" }
                }
              }
            }
          }
        }
      },
      "/api/v1/alerts/{alert_id}/note": {
        post: {
          tags: ["alerts"],
          summary: "Add workflow note to alert",
          description: "Requires Bearer token with `alerts.write` scope and alert write role.",
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: "alert_id", in: "path", required: true, schema: { type: "string" } }
          ],
          requestBody: {
            required: false,
            content: {
              "application/json": {
                schema: { '$ref': "#/components/schemas/AlertWorkflowWriteRequestV1" }
              }
            }
          },
          responses: {
            "200": {
              description: "Alert workflow note updated successfully",
              content: {
                "application/json": {
                  schema: { '$ref': "#/components/schemas/AlertWorkflowWriteResponseV1" }
                }
              }
            }
          }
        }
      },
      "/api/v1/alerts/{alert_id}/close": {
        post: {
          tags: ["alerts"],
          summary: "Close alert workflow",
          description: "Requires Bearer token with `alerts.write` scope and alert write role.",
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: "alert_id", in: "path", required: true, schema: { type: "string" } }
          ],
          requestBody: {
            required: false,
            content: {
              "application/json": {
                schema: { '$ref': "#/components/schemas/AlertWorkflowWriteRequestV1" }
              }
            }
          },
          responses: {
            "200": {
              description: "Alert workflow closed successfully",
              content: {
                "application/json": {
                  schema: { '$ref': "#/components/schemas/AlertWorkflowWriteResponseV1" }
                }
              }
            }
          }
        }
      },
      "/api/v1/evidence-export/jobs": {
        post: {
          tags: ["exports"],
          summary: "Create an evidence export job",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { '$ref': "#/components/schemas/EvidenceExportCreateRequest" }
              }
            }
          },
          responses: {
            "200": jsonResponse({ '$ref': "#/components/schemas/EvidenceExportJobCreateResponseV1" }, "Evidence export job created successfully")
          }
        },
        get: {
          tags: ["exports"],
          summary: "Read evidence export job list",
          responses: {
            "200": jsonResponse({ '$ref': "#/components/schemas/EvidenceExportJobsListResponseV1" }, "Evidence export job list returned successfully")
          }
        }
      },
      "/api/v1/evidence-export/jobs/{job_id}": {
        get: {
          tags: ["exports"],
          summary: "Read evidence export job detail",
          parameters: [
            { name: "job_id", in: "path", required: true, schema: { type: "string" } }
          ],
          responses: {
            "200": { description: "Evidence export job detail returned successfully" }
          }
        }
      },
      "/api/v1/evidence-export/jobs/{job_id}/download": {
        get: {
          tags: ["exports"],
          summary: "Download evidence export artifact",
          parameters: [
            { name: "job_id", in: "path", required: true, schema: { type: "string" } }
          ],
          responses: {
            "200": { description: "Evidence export artifact returned successfully" }
          }
        }
      },
      "/api/v1/dashboard/overview": {
        get: {
          tags: ["dashboard"],
          summary: "Read dashboard overview",
          responses: {
            "200": { description: "Dashboard overview returned successfully" }
          }
        }
      },
      "/api/v1/dashboard/overview_v2": {
        get: {
          tags: ["dashboard"],
          summary: "Read dashboard overview v2",
          responses: {
            "200": { description: "Dashboard overview v2 returned successfully" }
          }
        }
      },
      "/api/v1/reports/operation/{operation_id}": {
        get: {
          tags: ["operations"],
          summary: "Read frozen operation report v1 by operation id",
          parameters: [
            { name: "operation_id", in: "path", required: true, schema: { type: "string" } }
          ],
          responses: {
            "200": {
              description: "Operation report returned successfully",
              content: {
                "application/json": {
                  schema: { '$ref': "#/components/schemas/OperationReportSingleResponse" }
                }
              }
            }
          }
        }
      },
      "/api/v1/reports/field/{field_id}": {
        get: {
          tags: ["operations"],
          summary: "Read frozen operation report v1 list by field id",
          parameters: [
            { name: "field_id", in: "path", required: true, schema: { type: "string" } }
          ],
          responses: {
            "200": {
              description: "Field report list returned successfully",
              content: {
                "application/json": {
                  schema: { '$ref': "#/components/schemas/OperationReportFieldListResponse" }
                }
              }
            }
          }
        }
      },
      "/api/v1/reports/customer-dashboard/aggregate": {
        get: {
          tags: ["dashboard"],
          summary: "Read customer dashboard aggregate report",
          parameters: [
            { name: "field_ids[]", in: "query", required: false, schema: { type: "array", items: { type: "string" } } },
            { name: "time_range", in: "query", required: false, schema: { type: "string", enum: ["7d", "30d", "season"] } }
          ],
          responses: {
            "200": {
              description: "Customer dashboard aggregate returned successfully",
              content: {
                "application/json": {
                  schema: { '$ref': "#/components/schemas/CustomerDashboardAggregateResponse" }
                }
              }
            }
          }
        }
      },
      "/api/v1/ao-act/tasks/{act_task_id}/retry": {
        post: {
          tags: ["operations"],
          summary: "Retry an AO-ACT task before receipt exists",
          parameters: [
            { name: "act_task_id", in: "path", required: true, schema: { type: "string" } }
          ],
          responses: {
            "200": { description: "Retry accepted or explicitly rejected" }
          }
        }
      }
    }
  };
  return applyP13OpenApiAlignment(spec);
} // End helper.

function ref(name: string) {
  return { "$ref": `#/components/schemas/${name}` };
}

function jsonResponse(schema: any, description = "Success") {
  return {
    description,
    content: {
      "application/json": {
        schema,
      },
    },
  };
}

function pathParam(name: string, description?: string) {
  return { name, in: "path", required: true, schema: { type: "string" }, ...(description ? { description } : {}) };
}

function queryParam(name: string, schema: any, required = false) {
  return { name, in: "query", required, schema };
}

function applyP13OpenApiAlignment(spec: any) {
  const components = spec.components ?? (spec.components = {});
  const schemas = components.schemas ?? (components.schemas = {});
  Object.assign(schemas, {
    GenericOkResponse: {
      type: "object",
      properties: { ok: { type: "boolean" } },
      additionalProperties: true,
    },
    AuthMeResponse: {
      type: "object",
      required: ["ok", "actor_id", "token_id", "tenant_id", "project_id", "group_id", "scopes"],
      properties: {
        ok: { type: "boolean" },
        actor_id: { type: "string" },
        token_id: { type: "string" },
        tenant_id: { type: "string" },
        project_id: { type: "string" },
        group_id: { type: "string" },
        role: { type: ["string", "null"] },
        scopes: { type: "array", items: { type: "string" } },
      },
      additionalProperties: false,
    },
    AuthLoginRequest: {
      type: "object",
      required: ["token"],
      properties: { token: { type: "string" } },
      additionalProperties: false,
    },
    AuthLoginResponse: {
      type: "object",
      required: ["ok", "token", "provider", "actor_id", "token_id", "tenant_id", "project_id", "group_id", "role", "scopes"],
      properties: {
        ok: { type: "boolean" },
        token: { type: "string" },
        provider: { type: "string" },
        actor_id: { type: "string" },
        token_id: { type: "string" },
        tenant_id: { type: "string" },
        project_id: { type: "string" },
        group_id: { type: "string" },
        role: { type: "string" },
        scopes: { type: "array", items: { type: "string" } },
      },
      additionalProperties: false,
    },
    ProvidersResponse: {
      type: "object",
      properties: {
        ok: { type: "boolean" },
        mode: { type: "string" },
        idp_login_url: { type: ["string", "null"] },
        idp_logout_url: { type: ["string", "null"] },
        login_path: { type: "string" },
        logout_path: { type: "string" },
      },
      additionalProperties: false,
    },
  });


  delete spec.paths["/api/v1/operations/console"];
  delete spec.paths["/api/v1/approval-requests"];
  delete spec.paths["/api/v1/approval-requests/{request_id}/approve"];

  Object.assign(schemas, {
    JsonPrimitive: { oneOf: [{ type: "string" }, { type: "number" }, { type: "boolean" }] },
    PrimitiveRecord: {
      type: "object",
      additionalProperties: { oneOf: [{ type: "string" }, { type: "number" }, { type: "boolean" }] },
    },
    StringArray: { type: "array", items: { type: "string" } },
    TenantTriple: {
      type: "object",
      required: ["tenant_id", "project_id", "group_id"],
      properties: {
        tenant_id: { type: "string" },
        project_id: { type: "string" },
        group_id: { type: "string" },
      },
      additionalProperties: false,
    },
    HumanIssuer: {
      type: "object",
      required: ["kind", "id", "namespace"],
      properties: {
        kind: { type: "string", enum: ["human"] },
        id: { type: "string" },
        namespace: { type: "string" },
      },
      additionalProperties: false,
    },
    TargetRef: {
      type: "object",
      required: ["kind", "ref"],
      properties: {
        kind: { type: "string", enum: ["field", "area", "path", "device"] },
        ref: { type: "string" },
      },
      additionalProperties: false,
    },
    TimeWindow: {
      type: "object",
      required: ["start_ts", "end_ts"],
      properties: {
        start_ts: { type: "number" },
        end_ts: { type: "number" },
      },
      additionalProperties: false,
    },
    ParameterSchemaKey: {
      type: "object",
      required: ["name", "type"],
      properties: {
        name: { type: "string" },
        type: { type: "string", enum: ["number", "boolean", "enum"] },
        min: { type: "number" },
        max: { type: "number" },
        enum: { type: "array", items: { type: "string" } },
      },
      additionalProperties: false,
    },
    ParameterSchema: {
      type: "object",
      required: ["keys"],
      properties: { keys: { type: "array", minItems: 1, items: ref("ParameterSchemaKey") } },
      additionalProperties: false,
    },
    DeviceRef: {
      type: "object",
      required: ["kind", "ref"],
      properties: {
        kind: { type: "string", enum: ["device_ref_fact"] },
        ref: { type: "string" },
        note: { type: ["string", "null"] },
      },
      additionalProperties: false,
    },
    EvidenceLogRef: {
      type: "object",
      required: ["kind", "ref"],
      properties: { kind: { type: "string" }, ref: { type: "string" } },
      additionalProperties: false,
    },
    ExecutionActor: {
      type: "object",
      required: ["kind", "id", "namespace"],
      properties: {
        kind: { type: "string", enum: ["human", "script", "device"] },
        id: { type: "string" },
        namespace: { type: "string" },
      },
      additionalProperties: false,
    },
    ExecutionCoverage: {
      type: "object",
      required: ["kind", "ref"],
      properties: {
        kind: { type: "string", enum: ["area", "path", "field"] },
        ref: { type: "string" },
      },
      additionalProperties: false,
    },
    ResourceUsage: {
      type: "object",
      required: ["fuel_l", "electric_kwh", "water_l", "chemical_ml"],
      properties: {
        fuel_l: { type: ["number", "null"] },
        electric_kwh: { type: ["number", "null"] },
        water_l: { type: ["number", "null"] },
        chemical_ml: { type: ["number", "null"] },
      },
      additionalProperties: false,
    },
    ConstraintCheck: {
      type: "object",
      required: ["violated", "violations"],
      properties: { violated: { type: "boolean" }, violations: ref("StringArray") },
      additionalProperties: false,
    },
    EvidenceTrace: {
      type: "object",
      required: ["expected_requirements", "provided_kinds", "missing_requirements"],
      properties: {
        expected_requirements: ref("StringArray"),
        provided_kinds: ref("StringArray"),
        missing_requirements: ref("StringArray"),
      },
      additionalProperties: false,
    },
    ActionTaskRequest: {
      type: "object",
      required: ["tenant_id", "project_id", "group_id", "operation_plan_id", "approval_request_id", "issuer", "action_type", "target", "time_window", "parameter_schema", "parameters", "constraints"],
      properties: {
        tenant_id: { type: "string" },
        project_id: { type: "string" },
        group_id: { type: "string" },
        operation_plan_id: { type: "string" },
        approval_request_id: { type: "string" },
        program_id: { type: "string" },
        field_id: { type: "string" },
        season_id: { type: "string" },
        issuer: ref("HumanIssuer"),
        action_type: { type: "string" },
        target: ref("TargetRef"),
        time_window: ref("TimeWindow"),
        parameter_schema: ref("ParameterSchema"),
        parameters: ref("PrimitiveRecord"),
        constraints: ref("PrimitiveRecord"),
        device_refs: { type: "array", items: ref("DeviceRef") },
        meta: { type: "object", additionalProperties: true },
      },
      additionalProperties: false,
    },
    ActionTaskResponse: {
      type: "object",
      required: ["ok", "fact_id", "act_task_id", "precheck"],
      properties: {
        ok: { type: "boolean" },
        fact_id: { type: "string" },
        act_task_id: { type: "string" },
        precheck: {
          type: "object",
          required: ["action_hints", "reason_codes", "reason_details", "source"],
          properties: {
            action_hints: ref("StringArray"),
            reason_codes: ref("StringArray"),
            reason_details: { type: "array", items: { type: "object", additionalProperties: true } },
            source: { type: "string" },
          },
          additionalProperties: false,
        },
      },
      additionalProperties: false,
    },
    VariableActionTaskFromPrescriptionRequest: {
      type: "object",
      required: ["tenant_id", "project_id", "group_id", "prescription_id", "approval_request_id", "operation_plan_id", "device_id"],
      properties: {
        tenant_id: { type: "string" },
        project_id: { type: "string" },
        group_id: { type: "string" },
        prescription_id: { type: "string" },
        approval_request_id: { type: "string" },
        operation_plan_id: { type: "string" },
        device_id: { type: "string" },
      },
      additionalProperties: false,
    },
    VariableActionTaskFromPrescriptionResponse: {
      type: "object",
      required: ["ok", "act_task_id", "task_fact_id", "task_meta"],
      properties: {
        ok: { type: "boolean" },
        act_task_id: { type: "string" },
        task_fact_id: { type: "string" },
        task_meta: {
          type: "object",
          required: ["prescription_id", "recommendation_id", "operation_type", "variable_plan"],
          properties: {
            prescription_id: { type: "string" },
            recommendation_id: { type: "string" },
            operation_type: { type: "string" },
            variable_plan: { type: "object", additionalProperties: true },
          },
          additionalProperties: true,
        },
      },
      additionalProperties: false,
    },
    ActionReceiptRequest: {
      type: "object",
      required: ["tenant_id", "project_id", "group_id", "operation_plan_id", "act_task_id", "executor_id", "execution_time", "execution_coverage", "resource_usage", "logs_refs", "constraint_check", "observed_parameters"],
      properties: {
        tenant_id: { type: "string" },
        project_id: { type: "string" },
        group_id: { type: "string" },
        operation_plan_id: { type: "string" },
        act_task_id: { type: "string" },
        executor_id: ref("ExecutionActor"),
        execution_time: ref("TimeWindow"),
        execution_coverage: ref("ExecutionCoverage"),
        resource_usage: ref("ResourceUsage"),
        logs_refs: { type: "array", minItems: 1, items: ref("EvidenceLogRef") },
        status: { type: "string", enum: ["executed", "not_executed"] },
        constraint_check: ref("ConstraintCheck"),
        observed_parameters: ref("PrimitiveRecord"),
        device_refs: { type: "array", items: ref("DeviceRef") },
        meta: { type: "object", additionalProperties: true },
      },
      additionalProperties: false,
    },
    ActionReceiptResponse: {
      type: "object",
      required: ["ok", "fact_id", "evidence_trace"],
      properties: {
        ok: { type: "boolean" },
        fact_id: { type: "string" },
        terminal_deduped: { type: "boolean" },
        operation_plan_transition_fact_id: { type: "string" },
        operation_plan_fact_id: { type: "string" },
        evidence_trace: ref("EvidenceTrace"),
      },
      additionalProperties: false,
    },
    ActionExecutePlan: {
      type: "object",
      required: ["action_type", "target", "parameters", "execution_mode", "safe_guard", "failure_strategy", "idempotency_key"],
      properties: {
        action_type: { type: "string" },
        target: ref("TargetRef"),
        parameters: { type: "object", minProperties: 1, additionalProperties: true },
        execution_mode: { type: "string", enum: ["AUTO", "MANUAL"] },
        safe_guard: {
          type: "object",
          required: ["requires_approval"],
          properties: { requires_approval: { type: "boolean" } },
          additionalProperties: false,
        },
        failure_strategy: {
          type: "object",
          required: ["retryable", "max_retries"],
          properties: {
            retryable: { type: "boolean" },
            max_retries: { type: "integer", minimum: 0, maximum: 5 },
            fallback_action: { type: "string" },
          },
          additionalProperties: false,
        },
        device_capability_check: {
          type: "object",
          properties: { supported: { type: "boolean" }, reason: { type: "string" } },
          required: ["supported"],
          additionalProperties: false,
        },
        time_window: {
          type: "object",
          properties: { start_ts: { type: "number" }, end_ts: { type: "number" } },
          additionalProperties: false,
        },
        idempotency_key: { type: "string" },
      },
      additionalProperties: false,
    },
    ActionExecuteRequest: {
      type: "object",
      required: ["tenant_id", "project_id", "group_id", "operation_id", "execution_plan"],
      properties: {
        tenant_id: { type: "string" },
        project_id: { type: "string" },
        group_id: { type: "string" },
        operation_id: { type: "string" },
        execution_plan: ref("ActionExecutePlan"),
      },
      additionalProperties: false,
    },
    ActionExecuteResponse: {
      type: "object",
      required: ["ok"],
      properties: {
        ok: { type: "boolean" },
        act_task_id: { type: "string" },
        idempotent: { type: "boolean" },
        expected_evidence_requirements: ref("StringArray"),
        capability_resolution: { type: ["object", "null"], additionalProperties: true },
        fallback_state: { type: "object", additionalProperties: true },
        fallback_action: { type: "string" },
        error: { type: "string" },
        detail: { type: "object", additionalProperties: true },
      },
      additionalProperties: false,
    },
    OperationManualRequest: {
      type: "object",
      required: ["tenant_id", "project_id", "group_id", "field_id", "action_type", "parameters", "issuer", "command_id"],
      properties: {
        tenant_id: { type: "string" },
        project_id: { type: "string" },
        group_id: { type: "string" },
        field_id: { type: "string" },
        device_id: { type: "string" },
        action_type: { type: "string" },
        adapter_type: { type: "string" },
        parameters: ref("PrimitiveRecord"),
        issuer: ref("HumanIssuer"),
        command_id: { type: "string" },
        meta: { type: "object", additionalProperties: true },
      },
      additionalProperties: false,
    },
    OperationManualResponse: {
      type: "object",
      required: ["ok", "operation_id", "operation_plan_id", "act_task_id", "command_id"],
      properties: {
        ok: { type: "boolean" },
        operation_id: { type: "string" },
        operation_plan_id: { type: "string" },
        act_task_id: { type: "string" },
        command_id: { type: "string" },
        reused: { type: "boolean" },
      },
      additionalProperties: false,
    },
    ApprovalRequestCreateBody: {
      type: "object",
      required: ["tenant_id", "project_id", "group_id", "issuer", "action_type", "target", "time_window", "parameter_schema", "parameters", "constraints"],
      properties: {
        tenant_id: { type: "string" },
        project_id: { type: "string" },
        group_id: { type: "string" },
        field_id: { type: "string" },
        issuer: ref("HumanIssuer"),
        action_type: { type: "string" },
        target: { oneOf: [ref("TargetRef"), { type: "string" }] },
        time_window: ref("TimeWindow"),
        parameter_schema: { type: "object", additionalProperties: true },
        parameters: ref("PrimitiveRecord"),
        constraints: { type: "object", additionalProperties: true },
        meta: { type: "object", additionalProperties: true },
      },
      additionalProperties: false,
    },
    ApprovalRequestCreateResponse: {
      type: "object",
      required: ["ok", "fact_id", "request_id"],
      properties: { ok: { type: "boolean" }, fact_id: { type: "string" }, request_id: { type: "string" } },
      additionalProperties: false,
    },
    ApprovalRequestListItem: {
      type: "object",
      required: ["request_id"],
      properties: {
        request_id: { type: "string" }, tenant_id: { type: ["string", "null"] }, project_id: { type: ["string", "null"] }, group_id: { type: ["string", "null"] }, action_type: { type: ["string", "null"] }, status: { type: ["string", "null"] },
        target: { type: "object", properties: { device_id: { type: ["string", "null"] }, field_id: { type: ["string", "null"] } }, additionalProperties: false },
        parameters: { type: "object", properties: { amount_mm: { type: ["number", "null"] }, duration_sec: { type: ["number", "null"] } }, additionalProperties: false },
        constraints: { type: "object", properties: { requires_online_device: { type: ["boolean", "null"] }, requires_recent_telemetry: { type: ["boolean", "null"] } }, additionalProperties: false },
        created_at_ts: { type: ["number", "null"] },
      },
      additionalProperties: false,
    },

    ApprovalRequestListResponse: {
      type: "object",
      required: ["ok", "items"],
      properties: { ok: { type: "boolean" }, items: { type: "array", items: ref("ApprovalRequestListItem") } },
      additionalProperties: false,
    },
    ApprovalApproveBody: {
      type: "object",
      required: ["tenant_id", "project_id", "group_id", "request_id", "approved"],
      properties: {
        tenant_id: { type: "string" },
        project_id: { type: "string" },
        group_id: { type: "string" },
        request_id: { type: "string" },
        approved: { type: "boolean" },
        reason: { type: "string" },
      },
      additionalProperties: false,
    },
    ApprovalApproveResponse: {
      type: "object",
      required: ["ok", "request_id", "decision_id", "decision_fact_id"],
      properties: {
        ok: { type: "boolean" },
        request_id: { type: "string" },
        decision_id: { type: "string" },
        act_task_id: { type: "string" },
        ao_act_fact_id: { type: "string" },
        decision_fact_id: { type: "string" },
      },
      additionalProperties: false,
    },
    RecommendationGenerateBody: {
      type: "object",
      required: ["device_id", "field_id"],
      properties: {
        tenant_id: { type: "string" },
        project_id: { type: "string" },
        group_id: { type: "string" },
        device_id: { type: "string" },
        field_id: { type: "string" },
        crop_code: { type: "string" },
      },
      additionalProperties: false,
    },
    RecommendationGenerateResponse: { type: "object", required: ["ok", "recommendations", "fact_ids"], properties: { ok: { type: "boolean" }, recommendations: { type: "array", items: { type: "object", properties: { recommendation_id: { type: ["string", "null"] }, field_id: { type: ["string", "null"] }, device_id: { type: ["string", "null"] }, action_type: { type: ["string", "null"] }, recommendation_type: { type: ["string", "null"] }, title: { type: ["string", "null"] } }, additionalProperties: false } }, fact_ids: { type: "array", items: { type: "string" } } }, additionalProperties: false },

    RecommendationSubmitApprovalBody: {
      type: "object",
      properties: {
        tenant_id: { type: "string" },
        project_id: { type: "string" },
        group_id: { type: "string" },
      },
      additionalProperties: false,
    },
    RecommendationSubmitApprovalResponse: {
      type: "object",
      required: ["ok", "recommendation_id", "approval_request_id", "approval_fact_id", "mapping_fact_id", "operation_plan_id", "operation_plan_fact_id"],
      properties: {
        ok: { type: "boolean" },
        recommendation_id: { type: "string" },
        approval_request_id: { type: "string" },
        approval_fact_id: { type: "string" },
        mapping_fact_id: { type: "string" },
        operation_plan_id: { type: "string" },
        operation_plan_fact_id: { type: "string" },
      },
      additionalProperties: false,
    },
    DeviceUpsertRequest: {
      type: "object",
      required: ["device_template"],
      properties: {
        device_id: { type: "string" },
        display_name: { type: "string" },
        device_mode: { type: "string", enum: ["real", "simulator"] },
        device_template: { type: "string" },
        template_code: { type: "string" },
      },
      additionalProperties: false,
    },
    DeviceSkillBindingSummary: {
      type: "object",
      required: ["skill_id", "version", "category", "status", "bind_target", "trigger_stage"],
      properties: {
        skill_id: { type: "string" },
        version: { type: "string" },
        category: { type: "string" },
        status: { type: "string" },
        bind_target: { type: "string" },
        trigger_stage: { type: "string" },
      },
      additionalProperties: false,
    },

    DeviceUpsertResponse: {
      type: "object",
      required: ["ok", "tenant_id", "device_id", "device_mode", "device_template", "template_code", "fact_id", "skill_bindings"],
      properties: {
        ok: { type: "boolean" },
        tenant_id: { type: "string" },
        device_id: { type: "string" },
        display_name: { type: ["string", "null"] },
        device_mode: { type: "string" },
        device_template: { type: "string" },
        template_code: { type: "string" },
        fact_id: { type: "string" },
        skill_bindings: { type: "array", items: ref("DeviceSkillBindingSummary") },
      },
      additionalProperties: false,
    },
    DevicesListItem: {
      type: "object",
      required: ["device_id", "display_name", "device_mode", "device_template", "last_credential_id", "last_credential_status", "telemetry_status", "last_telemetry_ts_ms"],
      properties: {
        device_id: { type: "string" },
        display_name: { type: ["string", "null"] },
        device_mode: { type: "string" },
        device_template: { type: ["string", "null"] },
        last_credential_id: { type: ["string", "null"] },
        last_credential_status: { type: ["string", "null"] },
        telemetry_status: { type: ["string", "null"] },
        last_telemetry_ts_ms: { type: ["number", "null"] },
        field_id: { type: ["string", "null"] },
        field_name: { type: ["string", "null"] },
        bound_ts_ms: { type: ["number", "null"] },
        last_heartbeat_ts_ms: { type: ["number", "null"] },
        battery_percent: { type: ["number", "null"] },
        rssi_dbm: { type: ["number", "null"] },
        fw_ver: { type: ["string", "null"] },
        binding_status: { type: ["string", "null"] },
        missing_required_observation_skills: { type: "array", items: { type: "string" } },
        connection_status: { type: ["string", "null"] },
      },
      additionalProperties: false,
    },

    DevicesListResponse: {
      type: "object",
      required: ["ok", "devices"],
      properties: { ok: { type: "boolean" }, devices: { type: "array", items: ref("DevicesListItem") } },
      additionalProperties: false,
    },
    DeviceDetailResponse: {
      type: "object",
      required: ["ok", "item"],
      properties: {
        ok: { type: "boolean" },
        item: {
          type: ["object", "null"],
          properties: {
            device_id: { type: "string" }, tenant_id: { type: ["string", "null"] }, display_name: { type: ["string", "null"] }, device_mode: { type: ["string", "null"] }, created_ts_ms: { type: ["number", "null"] },
            last_credential_id: { type: ["string", "null"] }, last_credential_status: { type: ["string", "null"] }, field_id: { type: ["string", "null"] }, field_name: { type: ["string", "null"] },
            last_telemetry_ts_ms: { type: ["number", "null"] }, last_heartbeat_ts_ms: { type: ["number", "null"] }, battery_percent: { type: ["number", "null"] }, rssi_dbm: { type: ["number", "null"] }, fw_ver: { type: ["string", "null"] },
            connection_status: { type: ["string", "null"] }, binding_status: { type: ["string", "null"] }, missing_required_observation_skills: { type: "array", items: { type: "string" } },
            access_info: { type: "object", properties: { device_id: { type: "string" }, tenant_id: { type: "string" }, mqtt_client_id: { type: "string" }, telemetry_topic: { type: "string" }, heartbeat_topic: { type: "string" }, downlink_topic: { type: "string" }, receipt_topic: { type: "string" }, cmd_topic: { type: "string" }, ack_topic: { type: "string" }, payload_contract_version: { type: "string" }, auth_mode: { type: "string" }, secret_warning: { type: "string" } }, additionalProperties: false },
          },
          additionalProperties: false,
        },
      },
      additionalProperties: false,
    },

    DeviceCredentialIssueRequest: {
      type: "object",
      properties: { credential_id: { type: "string" } },
      additionalProperties: false,
    },
    DeviceCredentialIssueResponse: {
      type: "object",
      required: ["ok", "tenant_id", "device_id", "credential_id", "credential_secret", "credential_hash", "fact_id", "access_info"],
      properties: {
        ok: { type: "boolean" }, tenant_id: { type: "string" }, device_id: { type: "string" }, credential_id: { type: "string" }, credential_secret: { type: "string" }, credential_hash: { type: "string" }, fact_id: { type: "string" },
        access_info: { type: "object", properties: { device_id: { type: "string" }, tenant_id: { type: "string" }, mqtt_client_id: { type: "string" }, telemetry_topic: { type: "string" }, heartbeat_topic: { type: "string" }, downlink_topic: { type: "string" }, receipt_topic: { type: "string" }, cmd_topic: { type: "string" }, ack_topic: { type: "string" }, payload_contract_version: { type: "string" }, auth_mode: { type: "string" }, secret_warning: { type: "string" } }, additionalProperties: false }
      },
      additionalProperties: false,
    },

    DeviceCredentialRevokeRequest: { type: "object", properties: {}, additionalProperties: false },
    DeviceCredentialRevokeResponse: {
      type: "object",
      required: ["ok", "tenant_id", "device_id", "credential_id", "fact_id", "revoked_ts_ms"],
      properties: { ok: { type: "boolean" }, tenant_id: { type: "string" }, device_id: { type: "string" }, credential_id: { type: "string" }, fact_id: { type: "string" }, revoked_ts_ms: { type: "number" } },
      additionalProperties: false,
    },
    DeviceCapabilitiesRequest: {
      type: "object",
      required: ["capabilities"],
      properties: { capabilities: { type: "array", items: { type: "string", enum: ["irrigation", "valve"] } } },
      additionalProperties: false,
    },
    DeviceCapabilitiesResponse: {
      type: "object",
      required: ["ok", "tenant_id", "device_id", "capabilities", "updated_ts_ms"],
      properties: { ok: { type: "boolean" }, tenant_id: { type: "string" }, device_id: { type: "string" }, capabilities: { type: "array", items: { type: "string" } }, updated_ts_ms: { type: "number" }, fact_id: { type: "string" } },
      additionalProperties: false,
    },
    DeviceSkillBindingsReconcileRequest: { type: "object", properties: {}, additionalProperties: false },
    DeviceSkillBindingsReconcileResponse: {
      type: "object",
      required: ["ok", "device_id", "binding_status", "missing_required_observation_skills"],
      properties: { ok: { type: "boolean" }, device_id: { type: "string" }, binding_status: { type: ["string", "null"] }, missing_required_observation_skills: { type: "array", items: { type: "string" } }, fact_id: { type: ["string", "null"] } },
      additionalProperties: false,
    },

    DeviceOnboardingStatusResponse: {
      type: "object",
      required: ["ok", "tenant_id", "device_id", "display_name", "device_mode", "registration_completed", "credential_ready", "first_telemetry_uploaded", "created_ts_ms", "last_credential_id", "last_credential_status", "last_heartbeat_ts_ms", "last_telemetry_ts_ms", "access_info"],
      properties: {
        ok: { type: "boolean" }, tenant_id: { type: "string" }, device_id: { type: "string" }, display_name: { type: ["string", "null"] }, device_mode: { type: "string" }, registration_completed: { type: "boolean" }, credential_ready: { type: "boolean" }, first_telemetry_uploaded: { type: "boolean" }, created_ts_ms: { type: ["number", "null"] }, last_credential_id: { type: ["string", "null"] }, last_credential_status: { type: ["string", "null"] }, last_heartbeat_ts_ms: { type: ["number", "null"] }, last_telemetry_ts_ms: { type: ["number", "null"] }, access_info: { type: "object", additionalProperties: true }
      },
      additionalProperties: false,
    },
    SenseSubjectRef: {
      type: "object",
      required: ["projectId", "groupId"],
      properties: { projectId: { type: "string" }, groupId: { type: "string" } },
      additionalProperties: false,
    },
    SenseWindow: {
      type: "object",
      required: ["startTs", "endTs"],
      properties: { startTs: { type: "integer" }, endTs: { type: "integer" } },
      additionalProperties: false,
    },
    SenseTaskRequest: {
      type: "object",
      required: ["subjectRef", "window", "priority", "supporting_problem_state_id", "supporting_determinism_hash", "supporting_effective_config_hash"],
      properties: {
        subjectRef: ref("SenseSubjectRef"),
        window: ref("SenseWindow"),
        sense_kind: { type: "string" },
        sense_focus: { type: "string" },
        kind: { type: "string" },
        focus: { type: "string" },
        priority: { type: "string" },
        supporting_problem_state_id: { type: "string" },
        supporting_determinism_hash: { type: "string" },
        supporting_effective_config_hash: { type: "string" },
      },
      additionalProperties: false,
    },
    SenseTaskResponse: { type: "object", required: ["ok", "task_id", "fact_id"], properties: { ok: { type: "boolean" }, task_id: { type: "string" }, fact_id: { type: "string" } }, additionalProperties: false },
    SenseEvidenceRef: { type: "object", required: ["kind", "ref_id"], properties: { kind: { type: "string", enum: ["raw_sample_v1", "marker_v1", "import_run_v1", "fact_id"] }, ref_id: { type: "string" } }, additionalProperties: false },
    SenseReceiptRequest: {
      type: "object",
      required: ["task_id", "executed_at_ts", "result", "evidence_refs"],
      properties: {
        task_id: { type: "string" },
        executed_at_ts: { type: "integer" },
        result: { type: "string", enum: ["success", "fail", "partial"] },
        evidence_refs: { type: "array", minItems: 1, items: ref("SenseEvidenceRef") },
      },
      additionalProperties: false,
    },
    SenseReceiptResponse: { type: "object", required: ["ok", "receipt_id", "fact_id"], properties: { ok: { type: "boolean" }, receipt_id: { type: "string" }, fact_id: { type: "string" } }, additionalProperties: false },
    SenseTasksResponse: { type: "object", required: ["ok", "items"], properties: { ok: { type: "boolean" }, items: { type: "array", items: { type: "object", properties: { task_id: { type: "string" }, subject_ref: ref("SenseSubjectRef"), window: ref("SenseWindow"), sense_kind: { type: ["string", "null"] }, sense_focus: { type: ["string", "null"] }, priority: { type: ["string", "null"] }, status: { type: ["string", "null"] }, occurred_at: { type: ["string", "null"] } }, additionalProperties: false } } }, additionalProperties: false },

    SenseReceiptsResponse: { type: "object", required: ["ok", "items"], properties: { ok: { type: "boolean" }, items: { type: "array", items: { type: "object", properties: { receipt_id: { type: "string" }, task_id: { type: ["string", "null"] }, result: { type: ["string", "null"] }, executed_at_ts: { type: ["integer", "null"] }, occurred_at: { type: ["string", "null"] } }, additionalProperties: false } } }, additionalProperties: false },

    SenseNextTaskResponse: { type: "object", required: ["ok", "item"], properties: { ok: { type: "boolean" }, item: { type: ["object", "null"], properties: { task_id: { type: "string" }, subject_ref: ref("SenseSubjectRef"), window: ref("SenseWindow"), sense_kind: { type: ["string", "null"] }, sense_focus: { type: ["string", "null"] }, priority: { type: ["string", "null"] }, status: { type: ["string", "null"] }, occurred_at: { type: ["string", "null"] } }, additionalProperties: false } }, additionalProperties: false },

    SkillBindingCreateRequest: {
      type: "object",
      required: ["skill_id", "version", "category", "bind_target"],
      properties: {
        tenant_id: { type: "string" }, project_id: { type: "string" }, group_id: { type: "string" }, binding_id: { type: "string" }, skill_id: { type: "string" }, version: { type: "string" }, category: { type: "string" }, enabled: { type: "boolean" }, scope_type: { type: "string" }, trigger_stage: { type: "string" }, bind_target: { type: "string" }, rollout_mode: { type: "string" }, crop_code: { type: "string" }, device_type: { type: "string" }, priority: { type: "number" }, config_patch: { type: "object", additionalProperties: true },
      },
      additionalProperties: false,
    },
    SkillBindingWriteResponse: {
      type: "object",
      required: ["ok", "fact_id", "occurred_at", "binding", "api_contract_version"],
      properties: {
        ok: { type: "boolean" }, fact_id: { type: "string" }, occurred_at: { type: "string" }, api_contract_version: { type: "string" },
        binding: { type: "object", properties: { binding_id: { type: ["string", "null"] }, skill_id: { type: "string" }, version: { type: "string" }, category: { type: "string" }, status: { type: ["string", "null"] }, scope_type: { type: ["string", "null"] }, rollout_mode: { type: ["string", "null"] }, trigger_stage: { type: ["string", "null"] }, bind_target: { type: "string" }, crop_code: { type: ["string", "null"] }, device_type: { type: ["string", "null"] }, priority: { type: ["number", "null"] } }, additionalProperties: false }
      },
      additionalProperties: false,
    },

    SkillBindingOverrideRequest: {
      type: "object",
      required: ["skill_id", "version", "category", "bind_target"],
      properties: {
        tenant_id: { type: "string" }, project_id: { type: "string" }, group_id: { type: "string" }, binding_id: { type: "string" }, skill_id: { type: "string" }, version: { type: "string" }, category: { type: "string" }, enabled: { type: "boolean" }, scope_type: { type: "string" }, trigger_stage: { type: "string" }, bind_target: { type: "string" }, rollout_mode: { type: "string" }, crop_code: { type: "string" }, device_type: { type: "string" }, priority: { type: "number" }, config_patch: { type: "object", additionalProperties: true },
      },
      additionalProperties: false,
    },
    SkillsListResponse: {
      type: "object",
      required: ["ok", "page", "page_size", "total", "items", "api_contract_version"],
      properties: { ok: { type: "boolean" }, page: { type: "integer" }, page_size: { type: "integer" }, total: { type: "integer" }, api_contract_version: { type: "string" }, items: { type: "array", items: { type: "object", properties: { skill_id: { type: "string" }, version: { type: "string" }, display_name: { type: ["string", "null"] }, category: { type: ["string", "null"] }, legacy_category: { type: ["string", "null"] }, skill_type: { type: ["string", "null"] }, status: { type: ["string", "null"] }, trigger_stage: { type: ["string", "null"] }, scope_type: { type: ["string", "null"] }, rollout_mode: { type: ["string", "null"] }, crop_code: { type: ["string", "null"] }, device_type: { type: ["string", "null"] }, binding_status: { type: ["string", "null"] } }, additionalProperties: false } } },
      additionalProperties: false,
    },

    SkillDetailResponse: { type: "object", properties: { ok: { type: "boolean" }, item: { type: ["object", "null"], additionalProperties: true }, api_contract_version: { type: "string" } }, required: ["ok", "item", "api_contract_version"], additionalProperties: false },
    SkillBindingsResponse: { type: "object", properties: { ok: { type: "boolean" }, items_effective: { type: "array", items: { type: "object", properties: { binding_id: { type: ["string", "null"] }, skill_id: { type: "string" }, version: { type: "string" }, category: { type: ["string", "null"] }, status: { type: ["string", "null"] }, scope_type: { type: ["string", "null"] }, rollout_mode: { type: ["string", "null"] }, trigger_stage: { type: ["string", "null"] }, bind_target: { type: ["string", "null"] }, crop_code: { type: ["string", "null"] }, device_type: { type: ["string", "null"] }, priority: { type: ["number", "null"] } }, additionalProperties: false } }, items_history: { type: "array", items: { type: "object", properties: { binding_id: { type: ["string", "null"] }, skill_id: { type: "string" }, version: { type: "string" }, category: { type: ["string", "null"] }, status: { type: ["string", "null"] }, occurred_at: { type: ["string", "null"] }, bind_target: { type: ["string", "null"] } }, additionalProperties: false } }, overrides: { type: "array", items: { type: "object", properties: { binding_id: { type: ["string", "null"] }, skill_id: { type: "string" }, version: { type: "string" }, status: { type: ["string", "null"] }, bind_target: { type: ["string", "null"] } }, additionalProperties: false } }, api_contract_version: { type: "string" } }, required: ["ok", "items_effective", "items_history", "overrides", "api_contract_version"], additionalProperties: false },

    SkillRunsResponse: { type: "object", properties: { ok: { type: "boolean" }, page: { type: "integer" }, page_size: { type: "integer" }, total: { type: "integer" }, items: { type: "array", items: { type: "object", properties: { run_id: { type: "string" }, operation_id: { type: ["string", "null"] }, field_id: { type: ["string", "null"] }, device_id: { type: ["string", "null"] }, skill_id: { type: ["string", "null"] }, version: { type: ["string", "null"] }, category: { type: ["string", "null"] }, bind_target: { type: ["string", "null"] }, trigger_stage: { type: ["string", "null"] }, result_status: { type: ["string", "null"] }, occurred_at: { type: ["string", "null"] } }, additionalProperties: false } }, api_contract_version: { type: "string" } }, required: ["ok", "page", "page_size", "total", "items", "api_contract_version"], additionalProperties: false },

    OperationListResponse: { type: "object", properties: { ok: { type: "boolean" }, count: { type: "integer" }, items: { type: "array", items: { type: "object", properties: { operation_id: { type: ["string", "null"] }, operation_plan_id: { type: ["string", "null"] }, recommendation_id: { type: ["string", "null"] }, field_id: { type: ["string", "null"] }, device_id: { type: ["string", "null"] }, action_type: { type: ["string", "null"] }, final_status: { type: ["string", "null"] }, title: { type: ["string", "null"] }, created_at: { type: ["string", "null"] }, updated_at: { type: ["string", "null"] }, expected_effect: { type: ["string", "null"] } }, additionalProperties: false } }, recommendation_states: { type: "array", items: { type: "object", properties: { recommendation_id: { type: ["string", "null"] }, operation_id: { type: ["string", "null"] }, status: { type: ["string", "null"] } }, additionalProperties: false } }, device_states: { type: "array", items: { type: "object", properties: { device_id: { type: ["string", "null"] }, status: { type: ["string", "null"] }, last_telemetry_ts_ms: { type: ["number", "null"] } }, additionalProperties: false } } }, required: ["ok", "count", "items", "recommendation_states", "device_states"], additionalProperties: false },

    OperationDetailResponse: { type: "object", properties: { ok: { type: "boolean" }, item: { type: ["object", "null"], properties: { operation_id: { type: ["string", "null"] }, operation_plan_id: { type: ["string", "null"] }, recommendation_id: { type: ["string", "null"] }, field_id: { type: ["string", "null"] }, device_id: { type: ["string", "null"] }, action_type: { type: ["string", "null"] }, final_status: { type: ["string", "null"] }, title: { type: ["string", "null"] }, expected_effect: { type: ["string", "null"] }, report_json: { type: ["object", "null"], properties: { type: { type: ["string", "null"] }, summary: { type: ["string", "null"] }, root_cause: { type: ["string", "null"] }, risk: { type: ["string", "null"] }, recommendation: { type: ["string", "null"] }, evidence_refs: { type: "array", items: { type: "string" } }, roi_ledger: { type: ["object", "null"], properties: { water_saved: { type: "array", items: { type: "object", additionalProperties: true } }, labor_saved: { type: "array", items: { type: "object", additionalProperties: true } }, early_warning_lead_time: { type: "array", items: { type: "object", additionalProperties: true } }, first_pass_acceptance_rate: { type: "array", items: { type: "object", additionalProperties: true } }, low_confidence_items: { type: "array", items: { type: "object", additionalProperties: true } } }, additionalProperties: false } }, additionalProperties: false } }, additionalProperties: false } }, required: ["ok", "item"], additionalProperties: false },

    OperationEvidenceResponse: { type: "object", properties: { ok: { type: "boolean" }, item: { type: ["object", "null"], properties: { operation_plan_id: { type: ["string", "null"] }, operation_id: { type: ["string", "null"] }, recommendation: { type: ["object", "null"], properties: { recommendation_id: { type: ["string", "null"] }, title: { type: ["string", "null"] }, status: { type: ["string", "null"] } }, additionalProperties: false }, approval_decision: { type: ["object", "null"], properties: { decision_id: { type: ["string", "null"] }, approved: { type: ["boolean", "null"] }, reason: { type: ["string", "null"] } }, additionalProperties: false }, operation_plan: { type: ["object", "null"], properties: { operation_plan_id: { type: ["string", "null"] }, action_type: { type: ["string", "null"] }, status: { type: ["string", "null"] } }, additionalProperties: false }, task: { type: ["object", "null"], properties: { task_id: { type: ["string", "null"] }, action_type: { type: ["string", "null"] }, device_id: { type: ["string", "null"] } }, additionalProperties: false }, receipt: { type: ["object", "null"], properties: { receipt_id: { type: ["string", "null"] }, status: { type: ["string", "null"] }, device_id: { type: ["string", "null"] } }, additionalProperties: false }, acceptance: { type: ["object", "null"], properties: { verdict: { type: ["string", "null"] }, missing_evidence: { type: ["boolean", "null"] } }, additionalProperties: false } }, additionalProperties: false } }, required: ["ok", "item"], additionalProperties: false },

    OperationDetailPageResponse: { type: "object", properties: { ok: { type: "boolean" }, item: { type: ["object", "null"], properties: { operation: { type: ["object", "null"], properties: { operation_id: { type: ["string", "null"] }, operation_plan_id: { type: ["string", "null"] }, field_id: { type: ["string", "null"] }, device_id: { type: ["string", "null"] }, action_type: { type: ["string", "null"] }, final_status: { type: ["string", "null"] } }, additionalProperties: false }, recommendation: { type: ["object", "null"], properties: { recommendation_id: { type: ["string", "null"] }, title: { type: ["string", "null"] }, subtitle: { type: ["string", "null"] } }, additionalProperties: false }, approval: { type: ["object", "null"], properties: { request_id: { type: ["string", "null"] }, decision_id: { type: ["string", "null"] }, approved: { type: ["boolean", "null"] } }, additionalProperties: false }, execution: { type: ["object", "null"], properties: { task_id: { type: ["string", "null"] }, receipt_id: { type: ["string", "null"] }, executor_label: { type: ["string", "null"] } }, additionalProperties: false }, acceptance: { type: ["object", "null"], properties: { verdict: { type: ["string", "null"] }, missing_evidence: { type: ["boolean", "null"] } }, additionalProperties: false }, timeline: { type: "array", items: { type: "object", properties: { id: { type: ["string", "null"] }, type: { type: ["string", "null"] }, title: { type: ["string", "null"] }, ts_label: { type: ["string", "null"] } }, additionalProperties: false } } }, additionalProperties: false } }, required: ["ok", "item"], additionalProperties: false },

    ActionIndexResponse: { type: "object", properties: { ok: { type: "boolean" }, rows: { type: "array", items: { type: "object", properties: { act_task_id: { type: ["string", "null"] }, action_type: { type: ["string", "null"] }, device_id: { type: ["string", "null"] }, state: { type: ["string", "null"] }, ts_ms: { type: ["number", "null"] } }, additionalProperties: false } }, note: { type: "string" } }, required: ["ok", "rows", "note"], additionalProperties: false },

    RecommendationsListResponse: { type: "object", properties: { ok: { type: "boolean" }, items: { type: "array", items: { type: "object", properties: { recommendation_id: { type: ["string", "null"] }, field_id: { type: ["string", "null"] }, device_id: { type: ["string", "null"] }, title: { type: ["string", "null"] }, recommendation_type: { type: ["string", "null"] }, status: { type: ["string", "null"] } }, additionalProperties: false } }, count: { type: "integer" }, summary: { type: "object", properties: { total: { type: ["integer", "null"] }, pending: { type: ["integer", "null"] }, approved: { type: ["integer", "null"] }, rejected: { type: ["integer", "null"] } }, additionalProperties: false } }, required: ["ok"], additionalProperties: false },

    RecommendationDetailResponse: { type: "object", properties: { ok: { type: "boolean" }, item: { type: ["object", "null"], properties: { recommendation_id: { type: ["string", "null"] }, field_id: { type: ["string", "null"] }, device_id: { type: ["string", "null"] }, title: { type: ["string", "null"] }, recommendation_type: { type: ["string", "null"] }, status: { type: ["string", "null"] }, latest_derived_sensing_states: { type: "array", items: { type: "object", properties: { key: { type: ["string", "null"] }, value: { type: ["string", "number", "boolean", "null"] } }, additionalProperties: false } } }, additionalProperties: false } }, required: ["ok", "item"], additionalProperties: false },

    RecommendationControlPlaneResponse: { type: "object", properties: { ok: { type: "boolean" }, items: { type: "array", items: { type: "object", properties: { recommendation_id: { type: ["string", "null"] }, title: { type: ["string", "null"] }, status: { type: ["string", "null"] }, action_type: { type: ["string", "null"] } }, additionalProperties: false } }, summary: { type: "object", properties: { total: { type: ["integer", "null"] }, actionable: { type: ["integer", "null"] } }, additionalProperties: false } }, required: ["ok"], additionalProperties: false },

    PrescriptionContractV1: {
      type: "object",
      required: ["prescription_id", "recommendation_id", "tenant_id", "project_id", "group_id", "field_id", "operation_type", "spatial_scope", "timing_window", "operation_amount", "device_requirements", "risk", "evidence_refs", "approval_requirement", "acceptance_conditions", "status", "created_at", "updated_at"],
      properties: {
        prescription_id: { type: "string" },
        recommendation_id: { type: "string" },
        tenant_id: { type: "string" },
        project_id: { type: "string" },
        group_id: { type: "string" },
        field_id: { type: "string" },
        season_id: { type: ["string", "null"] },
        crop_id: { type: ["string", "null"] },
        zone_id: { type: ["string", "null"] },
        operation_type: { type: "string", enum: ["IRRIGATION", "FERTILIZATION", "SPRAYING", "INSPECTION", "SAMPLING", "OTHER"] },
        spatial_scope: { type: "object", additionalProperties: true },
        timing_window: { type: "object", additionalProperties: true },
        operation_amount: { type: "object", required: ["amount", "unit"], properties: { amount: { type: "number" }, unit: { type: "string" } }, additionalProperties: true },
        device_requirements: { type: "object", additionalProperties: true },
        risk: { type: "object", required: ["level", "reasons"], properties: { level: { type: "string", enum: ["LOW", "MEDIUM", "HIGH", "CRITICAL"] }, reasons: { type: "array", items: { type: "string" } } }, additionalProperties: false },
        evidence_refs: { type: "array", items: { type: "string" } },
        approval_requirement: { type: "object", required: ["required"], properties: { required: { type: "boolean" }, role: { type: ["string", "null"] } }, additionalProperties: true },
        acceptance_conditions: { type: "object", required: ["evidence_required"], properties: { evidence_required: { type: "array", items: { type: "string" } } }, additionalProperties: true },
        status: { type: "string", enum: ["DRAFT", "READY_FOR_APPROVAL", "APPROVAL_REQUESTED", "APPROVED", "REJECTED", "TASK_CREATED", "CANCELLED"] },
        created_at: { type: "string", format: "date-time" },
        updated_at: { type: "string", format: "date-time" },
        created_by: { type: ["string", "null"] },
      },
      additionalProperties: false,
    },
    PrescriptionFromRecommendationRequest: {
      type: "object",
      required: ["recommendation_id", "tenant_id", "project_id", "group_id", "field_id"],
      properties: {
        recommendation_id: { type: "string" },
        tenant_id: { type: "string" },
        project_id: { type: "string" },
        group_id: { type: "string" },
        field_id: { type: "string" },
        season_id: { type: ["string", "null"] },
        crop_id: { type: ["string", "null"] },
        zone_id: { type: ["string", "null"] },
      },
      additionalProperties: false,
    },
    PrescriptionFromRecommendationResponse: {
      type: "object",
      required: ["ok", "idempotent", "prescription"],
      properties: {
        ok: { type: "boolean" },
        idempotent: { type: "boolean" },
        prescription: ref("PrescriptionContractV1"),
      },
      additionalProperties: false,
    },
    VariableZoneRateV1: {
      type: "object",
      required: ["zone_id", "operation_type", "planned_amount", "unit"],
      properties: {
        zone_id: { type: "string" },
        operation_type: { type: "string", enum: ["IRRIGATION", "INSPECTION", "SAMPLING"] },
        planned_amount: { type: "number" },
        unit: { type: "string" },
        priority: { type: "string", enum: ["LOW", "MEDIUM", "HIGH", "CRITICAL"] },
        reason_codes: { type: "array", items: { type: "string" } },
        source_refs: { type: "array", items: { type: "string" } },
      },
      additionalProperties: false,
    },
    VariablePrescriptionPlanV1: {
      type: "object",
      required: ["mode", "zone_rates"],
      properties: {
        mode: { type: "string", enum: ["VARIABLE_BY_ZONE"] },
        zone_rates: { type: "array", minItems: 1, maxItems: 50, items: ref("VariableZoneRateV1") },
      },
      additionalProperties: false,
    },
    VariablePrescriptionCreateRequest: {
      type: "object",
      required: ["recommendation_id", "tenant_id", "project_id", "group_id", "field_id", "variable_plan"],
      properties: {
        recommendation_id: { type: "string" },
        tenant_id: { type: "string" },
        project_id: { type: "string" },
        group_id: { type: "string" },
        field_id: { type: "string" },
        season_id: { type: ["string", "null"] },
        crop_id: { type: ["string", "null"] },
        variable_plan: ref("VariablePrescriptionPlanV1"),
      },
      additionalProperties: false,
    },
    VariablePrescriptionCreateResponse: {
      type: "object",
      required: ["ok", "idempotent", "prescription"],
      properties: {
        ok: { type: "boolean" },
        idempotent: { type: "boolean" },
        prescription: ref("PrescriptionContractV1"),
      },
      additionalProperties: false,
    },
    PrescriptionReadResponse: {
      type: "object",
      required: ["ok", "prescription"],
      properties: {
        ok: { type: "boolean" },
        prescription: ref("PrescriptionContractV1"),
      },
      additionalProperties: false,
    },
    PrescriptionSubmitApprovalResponse: {
      type: "object",
      required: ["ok", "prescription_id", "approval_request_id", "prescription"],
      properties: {
        ok: { type: "boolean" },
        prescription_id: { type: "string" },
        approval_request_id: { type: "string" },
        prescription: ref("PrescriptionContractV1"),
      },
      additionalProperties: false,
    },



    VariableZoneApplicationV1: {
      type: "object",
      required: ["zone_id", "planned_amount", "applied_amount", "unit", "coverage_percent", "deviation_amount", "deviation_percent", "status"],
      properties: {
        zone_id: { type: "string" },
        planned_amount: { type: "number" },
        applied_amount: { type: "number" },
        unit: { type: "string" },
        coverage_percent: { type: "number" },
        deviation_amount: { type: "number" },
        deviation_percent: { type: "number" },
        status: { type: "string", enum: ["APPLIED", "PARTIAL", "SKIPPED"] },
      },
      additionalProperties: false,
    },
    VariableExecutionV1: {
      type: "object",
      required: ["mode", "zone_applications", "total_planned_amount", "total_applied_amount", "avg_coverage_percent"],
      properties: {
        mode: { type: "string", enum: ["VARIABLE_BY_ZONE"] },
        zone_applications: { type: "array", items: ref("VariableZoneApplicationV1") },
        total_planned_amount: { type: "number" },
        total_applied_amount: { type: "number" },
        avg_coverage_percent: { type: "number" },
      },
      additionalProperties: false,
    },
    AsAppliedApplicationV1: {
      type: "object",
      properties: {
        mode: { type: "string", enum: ["VARIABLE_BY_ZONE"], nullable: true },
        zone_id: { type: ["string", "null"] },
        planned_amount: { type: ["number", "null"] },
        planned_unit: { type: ["string", "null"] },
        applied_amount: { type: ["number", "null"] },
        applied_unit: { type: ["string", "null"] },
        total_planned_amount: { type: "number", nullable: true },
        total_applied_amount: { type: "number", nullable: true },
        avg_coverage_percent: { type: "number", nullable: true },
        zone_applications: { type: "array", items: ref("VariableZoneApplicationV1"), nullable: true },
        rate: { nullable: true },
        trace_id: { type: ["string", "null"] },
      },
      additionalProperties: true,
    },


    VariableAcceptanceExplanationCodeV1: {
      type: "string",
      enum: [
        "VARIABLE_IRRIGATION_APPLICATION_OK",
        "ZONE_APPLICATIONS_OK",
        "MISSING_VARIABLE_EXECUTION",
        "MISSING_ZONE_APPLICATIONS",
        "INVALID_ZONE_APPLICATION",
        "ZONE_APPLICATION_SKIPPED",
        "ZONE_COVERAGE_BELOW_THRESHOLD",
        "ZONE_AMOUNT_DEVIATION_EXCEEDED"
      ]
    },
    VariableAcceptanceMetricsV1: {
      type: "object",
      properties: {
        zone_application_count: { type: "number" },
        zone_completion_rate: { type: "number" },
        avg_zone_coverage_percent: { type: "number" },
        max_zone_deviation_percent: { type: "number" }
      },
      additionalProperties: true,
    },
    AsExecutedRecordV1: {
      type: "object",
      required: ["as_executed_id", "tenant_id", "project_id", "group_id", "task_id", "receipt_id", "executor", "planned", "executed", "deviation", "evidence_refs", "receipt_refs", "log_refs", "confidence", "created_at", "updated_at"],
      properties: {
        as_executed_id: { type: "string" },
        tenant_id: { type: "string" },
        project_id: { type: "string" },
        group_id: { type: "string" },
        task_id: { type: "string" },
        receipt_id: { type: "string" },
        prescription_id: { type: ["string", "null"] },
        field_id: { type: ["string", "null"] },
        executor: { type: "object", additionalProperties: true },
        planned: { type: "object", additionalProperties: true },
        executed: { type: "object", additionalProperties: true },
        deviation: { type: "object", additionalProperties: true },
        evidence_refs: { type: "array", items: {} },
        receipt_refs: { type: "array", items: {} },
        log_refs: { type: "array", items: {} },
        confidence: { type: "object", additionalProperties: true },
        created_at: { type: "string", format: "date-time" },
        updated_at: { type: "string", format: "date-time" },
      },
      additionalProperties: true,
    },
    AsAppliedMapV1: {
      type: "object",
      required: ["as_applied_id", "tenant_id", "project_id", "group_id", "task_id", "receipt_id", "prescription_id", "geometry", "coverage", "application", "evidence_refs", "log_refs", "created_at", "updated_at"],
      properties: {
        as_applied_id: { type: "string" },
        tenant_id: { type: "string" },
        project_id: { type: "string" },
        group_id: { type: "string" },
        field_id: { type: ["string", "null"] },
        zone_id: { type: ["string", "null"] },
        task_id: { type: "string" },
        receipt_id: { type: "string" },
        prescription_id: { type: "string" },
        geometry: { type: "object", additionalProperties: true },
        coverage: { type: "object", additionalProperties: true },
        application: ref("AsAppliedApplicationV1"),
        evidence_refs: { type: "array", items: {} },
        log_refs: { type: "array", items: {} },
        created_at: { type: "string", format: "date-time" },
        updated_at: { type: "string", format: "date-time" },
      },
      additionalProperties: true,
    },
    AsExecutedFromReceiptRequest: {
      type: "object",
      required: ["task_id", "receipt_id", "tenant_id", "project_id", "group_id"],
      properties: {
        task_id: { type: "string" },
        receipt_id: { type: "string" },
        tenant_id: { type: "string" },
        project_id: { type: "string" },
        group_id: { type: "string" },
      },
      additionalProperties: false,
    },
    AsExecutedFromReceiptResponse: {
      type: "object",
      required: ["ok", "as_executed", "as_applied", "idempotent"],
      properties: {
        ok: { type: "boolean" },
        as_executed: ref("AsExecutedRecordV1"),
        as_applied: ref("AsAppliedMapV1"),
        idempotent: { type: "boolean" },
      },
      additionalProperties: false,
    },


    RoiLedgerSummary: {
      type: "object",
      required: ["roi_ledger_id","roi_type","baseline_type","baseline_value","actual_value","delta_value","unit","value_kind","confidence","calculation_method","evidence_refs","source_skill_id","skill_trace_ref","field_memory_refs","customer_text"],
      properties: {
        roi_ledger_id: { type: "string" },
        roi_type: { type: "string" },
        baseline_type: { type: "string" },
        baseline_value: { type: ["number", "null"] },
        actual_value: { type: ["number", "null"] },
        delta_value: { type: ["number", "null"] },
        unit: { type: ["string", "null"] },
        value_kind: { type: "string" },
        confidence: { type: "object", additionalProperties: true },
        calculation_method: { type: "string" },
        evidence_refs: { type: "array", items: {} },
        source_skill_id: { type: ["string", "null"] },
        skill_trace_ref: { type: ["string", "null"] },
        field_memory_refs: { type: "array", items: {} },
        customer_text: { type: "string" },
      },
      additionalProperties: true,
    },

    RoiTypeV1: {
      type: "string",
      enum: ["WATER_SAVED", "COST_IMPACT", "EXECUTION_RELIABILITY", "LABOR_SAVED", "VARIABLE_WATER_SAVED", "ZONE_COMPLETION_RATE", "VARIABLE_EXECUTION_RELIABILITY"],
    },
    RoiLedgerV1: {
      type: "object",
      required: ["roi_ledger_id", "tenant_id", "project_id", "group_id", "roi_type", "baseline", "actual", "delta", "confidence", "evidence_refs", "calculation_method", "created_at", "updated_at"],
      properties: {
        roi_ledger_id: { type: "string" },
        tenant_id: { type: "string" },
        project_id: { type: "string" },
        group_id: { type: "string" },
        operation_id: { type: ["string", "null"] },
        task_id: { type: ["string", "null"] },
        prescription_id: { type: ["string", "null"] },
        as_executed_id: { type: ["string", "null"] },
        as_applied_id: { type: ["string", "null"] },
        field_id: { type: ["string", "null"] },
        season_id: { type: ["string", "null"] },
        zone_id: { type: ["string", "null"] },
        roi_type: ref("RoiTypeV1"),
        baseline: { type: "object", additionalProperties: true, description: "May include variable-zone fields such as zone_count, zone_baselines, zone_actuals, completion_rate, avg_coverage_percent, max_abs_deviation_percent, avg_abs_deviation_percent, deviation_over_threshold_count." },
        actual: { type: "object", additionalProperties: true, description: "May include variable-zone fields such as zone_count, zone_baselines, zone_actuals, completion_rate, avg_coverage_percent, max_abs_deviation_percent, avg_abs_deviation_percent, deviation_over_threshold_count." },
        delta: { type: "object", additionalProperties: true, description: "May include variable-zone fields such as zone_count, zone_baselines, zone_actuals, completion_rate, avg_coverage_percent, max_abs_deviation_percent, avg_abs_deviation_percent, deviation_over_threshold_count." },
        confidence: {
          type: "object",
          required: ["level", "basis", "reasons"],
          properties: {
            level: { type: "string", enum: ["HIGH", "MEDIUM", "LOW"] },
            basis: { type: "string", enum: ["measured", "estimated", "assumed"] },
            reasons: { type: "array", items: { type: "string" } },
          },
          additionalProperties: true,
        },
        evidence_refs: { type: "array", items: {} },
        calculation_method: { type: "string" },
        assumptions: { type: "object", additionalProperties: true, description: "May include variable-zone fields such as zone_count, zone_baselines, zone_actuals, completion_rate, avg_coverage_percent, max_abs_deviation_percent, avg_abs_deviation_percent, deviation_over_threshold_count." },
        uncertainty_notes: { type: ["string", "null"] },
        skill_trace_id: { type: ["string", "null"] },
        skill_refs: {
          type: "array",
          items: {
            type: "object",
            required: ["skill_id"],
            properties: {
              skill_id: { type: "string" },
              skill_version: { type: "string" },
              trace_id: { type: "string" },
              run_id: { type: "string" },
            },
            additionalProperties: false,
          },
        },
        created_at: { type: "string", format: "date-time" },
        updated_at: { type: "string", format: "date-time" },
      },
      additionalProperties: true,
    },
    RoiLedgerFromAsExecutedRequest: {
      type: "object",
      required: ["as_executed_id", "tenant_id", "project_id", "group_id"],
      properties: {
        as_executed_id: { type: "string" },
        tenant_id: { type: "string" },
        project_id: { type: "string" },
        group_id: { type: "string" },
        skill_trace_id: { type: "string" },
        skill_refs: {
          type: "array",
          items: {
            type: "object",
            required: ["skill_id"],
            properties: {
              skill_id: { type: "string" },
              skill_version: { type: "string" },
              trace_id: { type: "string" },
              run_id: { type: "string" },
            },
            additionalProperties: false,
          },
        },
      },
      additionalProperties: false,
    },
    RoiLedgerFromAsExecutedResponse: {
      type: "object",
      required: ["ok", "idempotent", "roi_ledgers"],
      properties: {
        ok: { type: "boolean" },
        idempotent: { type: "boolean" },
        roi_ledgers: { type: "array", items: ref("RoiLedgerV1") },
      },
      additionalProperties: false,
    },

    FormalAcceptanceSummaryV1: {
      type: "object",
      properties: {
        acceptance_id: { type: "string" },
        operation_plan_id: { type: "string" },
        verdict: { type: "string" },
      },
      additionalProperties: true,
    },
    FormalFieldMemoryFromAcceptanceRequest: {
      type: "object",
      required: ["tenant_id", "project_id", "group_id", "operation_plan_id", "acceptance_id", "field_memory_record_ref"],
      properties: {
        tenant_id: { type: "string" },
        project_id: { type: "string" },
        group_id: { type: "string" },
        operation_plan_id: { type: "string" },
        acceptance_id: { type: "string" },
        field_memory_record_ref: { type: "string", description: "Exact fact_id or field_memory_record_id for a committed P30-reviewed field_memory_record_v1 proof." },
      },
      additionalProperties: false,
    },
    FormalFieldMemoryTrustLayerV1: {
      type: "object",
      required: ["memory_lane", "trust_level", "formal_acceptance_id", "source_lane", "customer_visible_memory", "learning_eligible"],
      properties: {
        memory_lane: { type: "string", enum: ["FORMAL_FIELD_MEMORY"] },
        trust_level: { type: "string", enum: ["FORMAL_ACCEPTED"] },
        formal_acceptance_id: { type: "string" },
        source_lane: { type: "string", enum: ["FORMAL_OPERATION"] },
        customer_visible_memory: { type: "boolean" },
        learning_eligible: { type: "boolean" },
      },
      additionalProperties: false,
    },
    FormalFieldMemoryFromAcceptanceResponse: {
      type: "object",
      required: ["ok", "idempotent", "acceptance", "trust_layer", "field_memory"],
      properties: {
        ok: { type: "boolean" },
        idempotent: { type: "boolean" },
        acceptance: ref("FormalAcceptanceSummaryV1"),
        trust_layer: ref("FormalFieldMemoryTrustLayerV1"),
        field_memory: { type: "object", additionalProperties: true },
      },
      additionalProperties: false,
    },
    RoiLedgerFormalizeFromAcceptanceRequest: {
      type: "object",
      required: ["tenant_id", "project_id", "group_id", "operation_plan_id", "acceptance_id", "as_executed_id"],
      properties: {
        tenant_id: { type: "string" },
        project_id: { type: "string" },
        group_id: { type: "string" },
        operation_plan_id: { type: "string" },
        acceptance_id: { type: "string" },
        as_executed_id: { type: "string" },
      },
      additionalProperties: false,
    },
    RoiLedgerFormalizeTrustLayerV1: {
      type: "object",
      required: ["source_lane", "trust_level", "formal_acceptance_id", "formal_evidence_passed", "chain_validation_passed", "customer_visible_value"],
      properties: {
        source_lane: { type: "string", enum: ["FORMAL_ACCEPTANCE"] },
        trust_level: { type: "string", enum: ["FORMAL_ACCEPTED"] },
        formal_acceptance_id: { type: "string" },
        formal_evidence_passed: { type: "boolean" },
        chain_validation_passed: { type: "boolean" },
        customer_visible_value: { type: "boolean" },
      },
      additionalProperties: false,
    },
    RoiLedgerFormalizedItemV1: {
      type: "object",
      properties: {
        trust_level: { type: "string", enum: ["FORMAL_ACCEPTED"] },
        source_lane: { type: "string", enum: ["FORMAL_ACCEPTANCE"] },
        formal_acceptance_id: { type: "string" },
        formal_evidence_passed: { type: "boolean" },
        chain_validation_passed: { type: "boolean" },
        customer_visible_value: { type: "boolean" },
      },
      additionalProperties: true,
    },
    RoiLedgerFormalizeFromAcceptanceResponse: {
      type: "object",
      required: ["ok", "idempotent", "roi_ledgers"],
      properties: {
        ok: { type: "boolean" },
        idempotent: { type: "boolean" },
        acceptance: ref("FormalAcceptanceSummaryV1"),
        trust_layer: ref("RoiLedgerFormalizeTrustLayerV1"),
        roi_ledgers: { type: "array", items: ref("RoiLedgerFormalizedItemV1") },
      },
      additionalProperties: false,
    },
    RulePerformanceResponse: { type: "object", properties: { ok: { type: "boolean" }, items: { type: "array", items: { type: "object", properties: { rule_id: { type: ["string", "null"] }, execution_count: { type: ["integer", "null"] }, success_count: { type: ["integer", "null"] }, failure_count: { type: ["integer", "null"] }, avg_duration_ms: { type: ["number", "null"] } }, additionalProperties: false } }, item: { type: ["object", "null"], properties: { rule_id: { type: ["string", "null"] }, execution_count: { type: ["integer", "null"] }, success_count: { type: ["integer", "null"] }, failure_count: { type: ["integer", "null"] }, avg_duration_ms: { type: ["number", "null"] } }, additionalProperties: false } }, required: ["ok"], additionalProperties: false },

  });

  Object.assign(spec.components.schemas, {
    SkillContractV1: {
      type: "object",
      required: ["skill_id", "skill_version", "skill_category", "input_schema", "output_schema", "capabilities", "risk_level", "required_evidence", "tenant_scope", "crop_scope", "device_scope", "binding_priority", "enabled", "rollout_mode", "fallback_policy", "audit_policy"],
      properties: {
        skill_id: { type: "string" },
        skill_version: { type: "string" },
        skill_category: { type: "string", enum: ["sensing", "agronomy", "device", "acceptance", "roi", "other"] },
        input_schema: { type: "object", additionalProperties: true },
        output_schema: { type: "object", additionalProperties: true },
        capabilities: { type: "array", items: { type: "string" } },
        risk_level: { type: "string", enum: ["LOW", "MEDIUM", "HIGH", "CRITICAL"] },
        required_evidence: { type: "array", items: { type: "string" } },
        tenant_scope: { type: "array", items: { type: "string" } },
        crop_scope: { type: "array", items: { type: "string" } },
        device_scope: { type: "array", items: { type: "string" } },
        binding_priority: { type: "integer" },
        enabled: { type: "boolean" },
        rollout_mode: { type: "string", enum: ["all", "allowlist", "canary", "shadow"] },
        fallback_policy: {
          type: "object",
          required: ["mode"],
          properties: {
            mode: { type: "string", enum: ["none", "static_default", "delegate_skill"] },
            delegate_skill_id: { type: "string", nullable: true },
            reason: { type: "string", nullable: true },
          },
          additionalProperties: false,
        },
        audit_policy: {
          type: "object",
          required: ["level"],
          properties: {
            level: { type: "string", enum: ["minimal", "standard", "strict"] },
            retention_days: { type: "integer", nullable: true },
            include_input_snapshot: { type: "boolean" },
            include_output_snapshot: { type: "boolean" },
          },
          additionalProperties: false,
        },
      },
      additionalProperties: false,
    },
    SkillTraceV1: {
      type: "object",
      required: ["skill_id"],
      properties: {
        skill_id: { type: "string" },
        skill_version: { type: "string" },
        trace_id: { type: "string" },
        inputs: { type: "object", additionalProperties: true },
        outputs: { type: "object", additionalProperties: true },
        confidence: {
          type: "object",
          required: ["level", "basis"],
          properties: {
            level: { type: "string", enum: ["HIGH", "MEDIUM", "LOW"] },
            basis: { type: "string", enum: ["measured", "estimated", "assumed"] },
            reasons: { type: "array", items: { type: "string" } },
          },
          additionalProperties: false,
        },
        evidence_refs: { type: "array", items: { type: "string" } },
      },
      additionalProperties: false,
    },
    JudgeResultV2: {
      type: "object",
      required: ["judge_id", "judge_kind", "tenant_id", "project_id", "group_id", "verdict", "severity", "reasons", "inputs", "outputs", "confidence", "evidence_refs", "source_refs", "created_at", "created_ts_ms"],
      properties: {
        judge_id: { type: "string" },
        judge_kind: { type: "string", enum: ["EVIDENCE", "AGRONOMY", "EXECUTION"] },
        tenant_id: { type: "string" },
        project_id: { type: "string" },
        group_id: { type: "string" },
        verdict: { type: "string" },
        severity: { type: "string", enum: ["LOW", "MEDIUM", "HIGH", "CRITICAL"] },
        reasons: { type: "array", items: { type: "string" } },
        inputs: { type: "object", additionalProperties: true },
        outputs: { type: "object", additionalProperties: true },
        confidence: { type: "object", additionalProperties: true },
        evidence_refs: { type: "array", items: {} },
        source_refs: { type: "array", items: {} },
        created_at: { type: "string", format: "date-time" },
        created_ts_ms: { type: "integer", format: "int64" },
      },
      additionalProperties: true,
    },
    SkillRunV2: {
      type: "object",
      required: ["skill_run_id", "skill_id", "status", "created_at_ts_ms"],
      properties: {
        skill_run_id: { type: "string" },
        skill_id: { type: "string" },
        contract: ref("SkillContractV1"),
        status: { type: "string", enum: ["queued", "running", "success", "failed", "cancelled"] },
        tenant_id: { type: "string" },
        project_id: { type: "string" },
        group_id: { type: "string" },
        input: { type: "object", additionalProperties: true },
        output: { type: "object", additionalProperties: true },
        error: { type: "string" },
        trace: {
          type: "array",
          items: ref("SkillTraceV1"),
        },
        created_at_ts_ms: { type: "integer", format: "int64" },
        started_at_ts_ms: { type: "integer", format: "int64" },
        finished_at_ts_ms: { type: "integer", format: "int64" },
      },
      additionalProperties: true,
    },
    SkillRuntimeExecuteRequest: {
      type: "object",
      required: ["tenant_id", "project_id", "group_id", "skill_id", "version"],
      properties: {
        tenant_id: { type: "string" },
        project_id: { type: "string" },
        group_id: { type: "string" },
        skill_id: { type: "string" },
        version: { type: "string" },
        category: { type: "string" },
        bind_target: { type: "string" },
        field_id: { type: "string" },
        device_id: { type: "string" },
        operation_id: { type: "string" },
        operation_plan_id: { type: "string" },
        input: { type: "object", additionalProperties: true },
      },
      additionalProperties: true,
    },
    SkillRuntimeExecuteResponse: {
      type: "object",
      required: ["ok", "skill_run_id", "fact_id", "occurred_at"],
      properties: {
        ok: { type: "boolean" },
        skill_run_id: { type: "string" },
        fact_id: { type: "string" },
        occurred_at: { type: "string", format: "date-time" },
      },
      additionalProperties: true,
    },
    SkillRuntimeStatusResponse: {
      type: "object",
      properties: { ok: { type: "boolean" }, item: { type: "object", additionalProperties: true } },
      additionalProperties: true,
    },
    SkillRuntimeResultResponse: {
      type: "object",
      properties: { ok: { type: "boolean" }, item: { type: "object", additionalProperties: true }, source: { type: "string" } },
      additionalProperties: true,
    },
  });


  Object.assign(spec.paths, {
    "/api/v1/actions/index": {
      get: { tags: ["operations"], summary: "Read AO-ACT task index", parameters: [queryParam("tenant_id", { type: "string" }), queryParam("project_id", { type: "string" }), queryParam("group_id", { type: "string" }), queryParam("status", { type: "string" })], responses: { "200": jsonResponse(ref("ActionIndexResponse"), "AO-ACT task index") } }
    },
    "/api/v1/operations": {
      get: { tags: ["operations"], summary: "List operations", responses: { "200": jsonResponse(ref("OperationListResponse"), "Operations list") } }
    },
    "/api/v1/operations/{operation_id}": {
      get: { tags: ["operations"], summary: "Read operation summary", parameters: [pathParam("operation_id")], responses: { "200": jsonResponse(ref("OperationDetailResponse"), "Operation summary") } }
    },
    "/api/v1/operations/{operation_id}/evidence": {
      get: { tags: ["operations"], summary: "Read operation evidence bundle", parameters: [pathParam("operation_id")], responses: { "200": jsonResponse(ref("OperationEvidenceResponse"), "Operation evidence") } }
    },
    "/api/v1/operations/{operationPlanId}/detail": {
      get: { tags: ["operations"], summary: "Read operation detail page model", parameters: [pathParam("operationPlanId")], responses: { "200": jsonResponse(ref("OperationDetailPageResponse"), "Operation detail page model") } }
    },
    "/api/v1/operations/{operationPlanId}/evidence-export": {
      get: { tags: ["operations"], summary: "Export operation evidence package", parameters: [pathParam("operationPlanId")], responses: { "200": jsonResponse(ref("GenericOkResponse"), "Operation evidence export") } }
    },
    "/api/v1/skills/registry": {
      get: { tags: ["operations"], summary: "Legacy skills registry redirect", deprecated: true, responses: { "301": jsonResponse(ref("GenericOkResponse"), "Redirect to /api/v1/skills") } }
    },
    "/api/v1/skills": {
      get: { tags: ["operations"], summary: "List skills", responses: { "200": jsonResponse(ref("SkillsListResponse"), "Skills list") } }
    },
    "/api/v1/skills/{skill_id}": {
      get: { tags: ["operations"], summary: "Read skill detail", parameters: [pathParam("skill_id")], responses: { "200": jsonResponse(ref("SkillDetailResponse"), "Skill detail") } }
    },
    "/api/v1/skills/runs": {
      get: { tags: ["operations"], summary: "List skill runs", responses: { "200": jsonResponse(ref("SkillRunsResponse"), "Skill runs") } }
    },
    "/api/v1/skills/{skill_id}/enable": {
      post: { tags: ["operations"], summary: "Enable skill", parameters: [pathParam("skill_id")], responses: { "200": jsonResponse(ref("GenericOkResponse"), "Skill enabled") } }
    },
    "/api/v1/skills/{skill_id}/disable": {
      post: { tags: ["operations"], summary: "Disable skill", parameters: [pathParam("skill_id")], responses: { "200": jsonResponse(ref("GenericOkResponse"), "Skill disabled") } }
    },
    "/api/v1/skill/register": {
      post: {
        tags: ["operations"],
        summary: "Maintain declarative crop and real-device template packages in the existing Skill Registry",
        description: "Requires the existing skill.definition.write and skill.binding.write scopes on an unrestricted tenant admin. No executable code, device credential, physical qualification or scientific authority is registered. Device templates compose pre-reviewed canonical observation metrics only and cannot enable simulator or control. Supply the previous binding fact ID (null only for a new package) for concurrency safety.",
        requestBody: { required: true, content: { "application/json": { schema: {oneOf:[{
          type: "object", additionalProperties: false,
          required: ["schema","action","scope","crop_code","version","expected_binding_fact_id","reason"],
          properties: { schema: { type:"string",enum:["geox.manager.crop-package.v1"] }, action: { enum: ["install","disable"] },
            scope: {type:"object",additionalProperties:false,required:["tenant_id","project_id","group_id"],properties:{tenant_id:{type:"string"},project_id:{type:"string"},group_id:{type:"string"}}},
            crop_code:{type:"string"},version:{type:"string"},expected_binding_fact_id:{type:"string",nullable:true},reason:{type:"string",minLength:1,maxLength:1000},
            descriptor:{type:"object",additionalProperties:false,required:["crop_code","label","products"],properties:{crop_code:{type:"string"},label:{type:"string"},products:{type:"array",minItems:1,maxItems:16,items:{type:"object",additionalProperties:false,required:["product_type","label"],properties:{product_type:{type:"string"},label:{type:"string"}}}},methods:{type:"object",additionalProperties:false,required:["thermal_method_id","reviewed_sowing_adapter","production_science_adapter"],properties:{thermal_method_id:{type:"string",nullable:true},reviewed_sowing_adapter:{type:"string",nullable:true},production_science_adapter:{type:"string",nullable:true}}}}}
          },
          oneOf:[{properties:{action:{enum:["install"]}},required:["descriptor"]},{properties:{action:{enum:["disable"]}},not:{required:["descriptor"]}}]
        },{
          type:"object",additionalProperties:false,required:["schema","action","scope","template_code","version","expected_binding_fact_id","reason"],
          properties:{schema:{type:"string",enum:["geox.manager.device-template-package.v1"]},action:{enum:["install","disable"]},
            scope:{type:"object",additionalProperties:false,required:["tenant_id","project_id","group_id"],properties:{tenant_id:{type:"string"},project_id:{type:"string"},group_id:{type:"string"}}},
            template_code:{type:"string",pattern:"^[a-z][a-z0-9_-]{0,63}$"},version:{type:"string"},expected_binding_fact_id:{type:"string",nullable:true},reason:{type:"string",minLength:1,maxLength:1000},
            descriptor:{type:"object",additionalProperties:false,required:["template_code","label","metrics"],properties:{template_code:{type:"string"},label:{type:"string"},metrics:{type:"array",minItems:1,maxItems:16,items:{type:"object",additionalProperties:false,required:["metric","label","group"],properties:{metric:{type:"string"},label:{type:"string"},group:{enum:["weather","soil","water","other"]}}}}}}},
          oneOf:[{properties:{action:{enum:["install"]}},required:["descriptor"]},{properties:{action:{enum:["disable"]}},not:{required:["descriptor"]}}]
        }]} } } },
        responses: { "200": jsonResponse(ref("GenericOkResponse"), "Identical current package; no write"), "201": jsonResponse(ref("GenericOkResponse"), "Package binding and exact definition recorded"), "400": jsonResponse(ref("GenericOkResponse"), "Invalid declarative package"), "403": jsonResponse(ref("GenericOkResponse"), "Existing maintenance scopes required"), "404": jsonResponse(ref("GenericOkResponse"), "Scope mismatch"), "409": jsonResponse(ref("GenericOkResponse"), "Version or binding conflict") }
      }
    },
    "/api/v1/skill/bind": {
      post: {
        tags: ["operations"],
        summary: "Bind skill to target scope",
        requestBody: { required: true, content: { "application/json": { schema: ref("SkillBindingCreateRequest") } } },
        responses: { "200": jsonResponse(ref("SkillBindingWriteResponse"), "Skill binding created") }
      }
    },
    "/api/v1/skill/health": {
      get: {
        tags: ["operations"],
        summary: "Skill module health",
        responses: { "200": jsonResponse(ref("GenericOkResponse"), "Skill module health") }
      }
    },
    "/api/v1/skill/execute": {
      post: {
        tags: ["operations"],
        summary: "Execute runtime skill and create formal skill_run_id",
        description: "Runtime write endpoint. Creates a skill_run_v1 fact and returns skill_run_id/fact_id/occurred_at.",
        requestBody: { required: true, content: { "application/json": { schema: ref("SkillRuntimeExecuteRequest") } } },
        responses: { "202": jsonResponse(ref("SkillRuntimeExecuteResponse"), "Skill runtime accepted") }
      }
    },
    "/api/v1/skill/status/{skill_run_id}": {
      get: {
        tags: ["operations"],
        summary: "Read runtime skill status by skill_run_id",
        description: "Runtime read endpoint for per-run status.",
        parameters: [pathParam("skill_run_id")],
        responses: { "200": jsonResponse(ref("SkillRuntimeStatusResponse"), "Skill runtime status") }
      }
    },
    "/api/v1/skill/results/{skill_run_id}": {
      get: {
        tags: ["operations"],
        summary: "Read skill run result by run id",
        description: "Runtime read endpoint for per-run result payload.",
        parameters: [pathParam("skill_run_id")],
        responses: { "200": jsonResponse(ref("SkillRuntimeResultResponse"), "Skill run detail") }
      }
    },
    "/api/v1/skill/trace/{trace_id}": {
      get: {
        tags: ["operations"],
        summary: "Read skill trace by trace id",
        parameters: [pathParam("trace_id")],
        responses: { "200": jsonResponse(ref("SkillTraceV1"), "Skill trace detail") }
      }
    },
    "/api/v1/agronomy/rule-performance": {
      get: { tags: ["operations"], summary: "Read agronomy rule performance list", responses: { "200": jsonResponse(ref("RulePerformanceResponse"), "Rule performance list") } }
    },
    "/api/v1/agronomy/rule-performance/{rule_id}": {
      get: { tags: ["operations"], summary: "Read agronomy rule performance detail", parameters: [pathParam("rule_id")], responses: { "200": jsonResponse(ref("RulePerformanceResponse"), "Rule performance detail") } }
    },
    "/api/v1/agronomy/recommendations": {
      get: { tags: ["operations"], summary: "List agronomy recommendations", responses: { "200": jsonResponse(ref("RecommendationsListResponse"), "Recommendations list") } }
    },
    "/api/v1/agronomy/recommendations/{recommendation_id}": {
      get: { tags: ["operations"], summary: "Read agronomy recommendation", parameters: [pathParam("recommendation_id")], responses: { "200": jsonResponse(ref("RecommendationDetailResponse"), "Recommendation detail") } }
    },
    "/api/v1/agronomy/recommendations/control-plane": {
      get: { tags: ["operations"], summary: "Read agronomy recommendations control-plane projection", responses: { "200": jsonResponse(ref("RecommendationControlPlaneResponse"), "Recommendation control-plane projection") } }
    },
    "/api/v1/agronomy/recommendations/{recommendation_id}/control-plane": {
      get: { tags: ["operations"], summary: "Read agronomy recommendation control-plane projection", parameters: [pathParam("recommendation_id")], responses: { "200": jsonResponse(ref("RecommendationControlPlaneResponse"), "Recommendation control-plane detail") } }
    },
    "/api/v1/simulators/irrigation/execute": {
      post: { tags: ["operations"], summary: "Execute irrigation simulator", responses: { "200": jsonResponse(ref("GenericOkResponse"), "Simulator execution result") } }
    },
    "/api/v1/judge/health": {
      get: { tags: ["judge"], summary: "Judge V2 module health", responses: { "200": jsonResponse(ref("GenericOkResponse"), "Judge V2 health") } }
    },
    "/api/v1/judge/evidence/evaluate": {
      post: { tags: ["judge"], summary: "Evaluate evidence judge", responses: { "200": { description: "Judge result created" } } }
    },
    "/api/v1/judge/agronomy/evaluate": {
      post: { tags: ["judge"], summary: "Evaluate agronomy judge", responses: { "200": { description: "Judge result created" } } }
    },
    "/api/v1/judge/execution/evaluate": {
      post: { tags: ["judge"], summary: "Evaluate execution judge", responses: { "200": { description: "Judge result created" } } }
    },
    "/api/v1/judge/results/{judge_id}": {
      get: {
        tags: ["judge"],
        summary: "Read judge result by id",
        parameters: [
          pathParam("judge_id"),
          queryParam("tenant_id", { type: "string" }, true),
          queryParam("project_id", { type: "string" }, true),
          queryParam("group_id", { type: "string" }, true),
        ],
        responses: { "200": { description: "Judge result detail" } }
      }
    },
    "/api/v1/judge/results/by-kind/{judge_kind}": {
      get: {
        tags: ["judge"],
        summary: "List judge results by kind",
        parameters: [
          pathParam("judge_kind"),
          queryParam("tenant_id", { type: "string" }, true),
          queryParam("project_id", { type: "string" }, true),
          queryParam("group_id", { type: "string" }, true),
          queryParam("limit", { type: "integer" })
        ],
        responses: { "200": { description: "Judge result list" } }
      }
    },
    "/api/v1/judge/results/by-field/{field_id}": {
      get: {
        tags: ["judge"],
        summary: "List judge results by field",
        parameters: [
          pathParam("field_id"),
          queryParam("tenant_id", { type: "string" }, true),
          queryParam("project_id", { type: "string" }, true),
          queryParam("group_id", { type: "string" }, true),
          queryParam("limit", { type: "integer" })
        ],
        responses: { "200": { description: "Judge result list" } }
      }
    },
    "/api/v1/judge/results/by-task/{task_id}": {
      get: {
        tags: ["judge"],
        summary: "List judge results by task",
        parameters: [
          pathParam("task_id"),
          queryParam("tenant_id", { type: "string" }, true),
          queryParam("project_id", { type: "string" }, true),
          queryParam("group_id", { type: "string" }, true),
          queryParam("limit", { type: "integer" })
        ],
        responses: { "200": { description: "Judge result list" } }
      }
    },
    "/api/v1/judge/results/by-prescription/{prescription_id}": {
      get: {
        tags: ["judge"],
        summary: "List judge results by prescription",
        parameters: [
          pathParam("prescription_id"),
          queryParam("tenant_id", { type: "string" }, true),
          queryParam("project_id", { type: "string" }, true),
          queryParam("group_id", { type: "string" }, true),
          queryParam("limit", { type: "integer" })
        ],
        responses: { "200": { description: "Judge result list" } }
      }
    },
  });


  Object.assign(spec.paths, {
    "/api/v1/operator/twin/fields/{field_id}": {
      get: {
        tags: ["Operator Twin"],
        summary: "Get Operator Field Twin Workspace",
        operationId: "getOperatorFieldTwinWorkspaceV1",
        security: [{ bearerAuth: [] }],
        parameters: [pathParam("field_id")],
        responses: {
          "200": jsonResponse({ type: "object", required: ["ok", "source", "operator_field_twin_workspace_v1"], properties: { ok: { type: "boolean" }, source: { type: "string" }, operator_field_twin_workspace_v1: { type: "object" } } }, "Operator field twin workspace response"),
          "400": { description: "Bad request" },
          "401": { description: "Unauthorized" },
          "500": { description: "Internal error" },
        },
      },
    },
    "/api/v1/operator/twin/fields/{field_id}/evidence": {
      get: {
        tags: ["Operator Twin"],
        summary: "Get Operator Field Twin Evidence Quality",
        operationId: "getOperatorFieldTwinEvidenceQualityV1",
        security: [{ bearerAuth: [] }],
        parameters: [pathParam("field_id")],
        responses: {
          "200": jsonResponse({ type: "object", required: ["ok", "surface", "writeReady", "approvalReady", "taskCreationReady", "dispatchReady"], properties: { ok: { type: "boolean" }, surface: { type: "string", enum: ["OPERATOR"] }, writeReady: { type: "boolean", enum: [false] }, approvalReady: { type: "boolean", enum: [false] }, taskCreationReady: { type: "boolean", enum: [false] }, dispatchReady: { type: "boolean", enum: [false] }, field_id: { type: "string" }, status: { type: "string" }, unavailable_reason: { type: "string", nullable: true }, evidence_refs: { type: "array", items: { type: "string" } }, operator_field_twin_evidence_quality_v1: { type: "object" } } }, "Operator read-only empty-safe response"),
          "400": { description: "Bad request" },
          "401": { description: "Unauthorized" },
          "500": { description: "Internal error" },
        },
      },
    },
    "/api/v1/operator/twin/fields/{field_id}/calibration": {
      get: {
        tags: ["Operator Twin"],
        summary: "Get Operator Field Twin Calibration Replay",
        operationId: "getOperatorFieldTwinCalibrationReplayV1",
        security: [{ bearerAuth: [] }],
        parameters: [pathParam("field_id")],
        responses: {
          "200": jsonResponse({ type: "object", required: ["ok", "surface", "writeReady", "approvalReady", "taskCreationReady", "dispatchReady"], properties: { ok: { type: "boolean" }, surface: { type: "string", enum: ["OPERATOR"] }, writeReady: { type: "boolean", enum: [false] }, approvalReady: { type: "boolean", enum: [false] }, taskCreationReady: { type: "boolean", enum: [false] }, dispatchReady: { type: "boolean", enum: [false] }, field_id: { type: "string" }, status: { type: "string" }, unavailable_reason: { type: "string", nullable: true }, evidence_refs: { type: "array", items: { type: "string" } }, operator_field_twin_calibration_replay_v1: { type: "object" } } }, "Operator read-only empty-safe response"),
          "400": { description: "Bad request" },
          "401": { description: "Unauthorized" },
          "500": { description: "Internal error" },
        },
      },
    },
    "/api/v1/operator/twin/fields/{field_id}/post-irrigation": {
      get: {
        tags: ["Operator Twin"],
        summary: "Get Operator Field Twin Post-Irrigation Verification",
        operationId: "getOperatorFieldTwinPostIrrigationVerificationV1",
        security: [{ bearerAuth: [] }],
        parameters: [pathParam("field_id")],
        responses: {
          "200": jsonResponse({ type: "object", required: ["ok", "surface", "writeReady", "approvalReady", "taskCreationReady", "dispatchReady"], properties: { ok: { type: "boolean" }, surface: { type: "string", enum: ["OPERATOR"] }, writeReady: { type: "boolean", enum: [false] }, approvalReady: { type: "boolean", enum: [false] }, taskCreationReady: { type: "boolean", enum: [false] }, dispatchReady: { type: "boolean", enum: [false] }, field_id: { type: "string" }, status: { type: "string" }, unavailable_reason: { type: "string", nullable: true }, evidence_refs: { type: "array", items: { type: "string" } }, operator_field_twin_post_irrigation_verification_v1: { type: "object" } } }, "Operator read-only empty-safe response"),
          "400": { description: "Bad request" },
          "401": { description: "Unauthorized" },
          "500": { description: "Internal error" },
        },
      },
    },
    "/api/v1/operator/twin/fields/{field_id}/scenarios": {
      get: {
        tags: ["Operator Twin"],
        summary: "Get Operator Field Twin Scenario Compare",
        operationId: "getOperatorFieldTwinScenarioCompareV1",
        security: [{ bearerAuth: [] }],
        parameters: [pathParam("field_id")],
        responses: {
          "200": jsonResponse({ type: "object", required: ["ok", "source", "operator_field_twin_scenario_compare_v1"], properties: { ok: { type: "boolean" }, source: { type: "string" }, operator_field_twin_scenario_compare_v1: { type: "object" } } }, "Operator field twin scenario compare response"),
          "400": { description: "Bad request" },
          "401": { description: "Unauthorized" },
          "500": { description: "Internal error" },
        },
      },
    },
    "/api/v1/operator/twin/fields/{field_id}/scenarios/{scenario_set_id}/options/{option_id}/submit-recommendation": {
      post: {
        tags: ["Operator Twin"],
        summary: "Submit Operator Scenario Recommendation",
        operationId: "submitOperatorScenarioRecommendationV1",
        security: [{ bearerAuth: [] }],
        parameters: [pathParam("field_id"), pathParam("scenario_set_id"), pathParam("option_id")],
        requestBody: { required: true, content: { "application/json": { schema: { type: "object", properties: { tenant_id: { type: "string" }, project_id: { type: "string" }, group_id: { type: "string" }, operator_id: { type: "string" }, submission_reason: { type: "string" }, idempotency_key: { type: "string" } } } } } },
        responses: {
          "200": jsonResponse({ type: "object", required: ["ok", "source", "operator_scenario_recommendation_submission_v1"], properties: { ok: { type: "boolean" }, source: { type: "string" }, operator_scenario_recommendation_submission_v1: { type: "object" } } }, "Operator scenario recommendation submission response"),
          "400": { description: "Bad request" },
          "401": { description: "Unauthorized" },
          "500": { description: "Internal error" },
        },
      },
    },
    "/api/v1/actions/task": { post: { tags: ["operations"], summary: "Create AO-ACT task", requestBody: { required: true, content: { "application/json": { schema: ref("ActionTaskRequest") } } }, responses: { "200": jsonResponse(ref("ActionTaskResponse"), "AO-ACT task accepted") } } },
    "/api/v1/actions/task/from-variable-prescription": { post: { tags: ["operations"], summary: "Create AO-ACT task from variable prescription", requestBody: { required: true, content: { "application/json": { schema: ref("VariableActionTaskFromPrescriptionRequest") } } }, responses: { "200": jsonResponse(ref("VariableActionTaskFromPrescriptionResponse"), "Variable action task accepted") } } },
    "/api/v1/actions/receipt": { post: { tags: ["operations"], summary: "Submit AO-ACT receipt", requestBody: { required: true, content: { "application/json": { schema: ref("ActionReceiptRequest") } } }, responses: { "200": jsonResponse(ref("ActionReceiptResponse"), "AO-ACT receipt accepted") } } },
    "/api/v1/actions/receipt/from-task": { post: { tags: ["operations"], summary: "Submit AO-ACT receipt v1 from task", security: [{ bearerAuth: [] }], "x-auth-scope": "action.receipt.submit", "x-audience": "executor/operator", "x-boundary": "official", "x-owner": "executor-service / act-service", requestBody: { required: true, content: { "application/json": { schema: { type: "object" } } } }, responses: { "200": jsonResponse({ type: "object" }, "AO-ACT receipt v1 recorded") } } },
    "/api/v1/actions/execute": { post: { tags: ["operations"], summary: "Execute action via control plane", requestBody: { required: true, content: { "application/json": { schema: ref("ActionExecuteRequest") } } }, responses: { "200": jsonResponse(ref("ActionExecuteResponse"), "Action execution accepted") } } },
    "/api/v1/operations/manual": { post: { tags: ["operations"], summary: "Create manual operation", requestBody: { required: true, content: { "application/json": { schema: ref("OperationManualRequest") } } }, responses: { "200": jsonResponse(ref("OperationManualResponse"), "Manual operation created") } } },
    "/api/v1/approvals/request": { post: { tags: ["operations"], summary: "Create approval request", requestBody: { required: true, content: { "application/json": { schema: ref("ApprovalRequestCreateBody") } } }, responses: { "200": jsonResponse(ref("ApprovalRequestCreateResponse"), "Approval request created") } } },
    "/api/v1/approvals/requests": { get: { tags: ["operations"], summary: "List approval requests", responses: { "200": jsonResponse(ref("ApprovalRequestListResponse"), "Approval request list") } } },
    "/api/v1/approvals/approve": { post: { tags: ["operations"], summary: "Approve or reject an approval request", requestBody: { required: false, content: { "application/json": { schema: ref("ApprovalApproveBody") } } }, responses: { "200": jsonResponse(ref("ApprovalApproveResponse"), "Approval decision recorded") } } },
    "/api/v1/recommendations/generate": { post: { tags: ["operations"], summary: "Generate agronomy recommendation", requestBody: { required: true, content: { "application/json": { schema: ref("RecommendationGenerateBody") } } }, responses: { "200": jsonResponse(ref("RecommendationGenerateResponse"), "Recommendation generation result") } } },
    "/api/v1/recommendations/{recommendation_id}/submit-approval": { post: { tags: ["operations"], summary: "Submit recommendation for approval", parameters: [pathParam("recommendation_id")], requestBody: { required: false, content: { "application/json": { schema: ref("RecommendationSubmitApprovalBody") } } }, responses: { "200": jsonResponse(ref("RecommendationSubmitApprovalResponse"), "Recommendation approval submitted") } } },
    "/api/v1/prescriptions/from-recommendation": { post: { tags: ["operations"], summary: "Create prescription from recommendation", requestBody: { required: true, content: { "application/json": { schema: ref("PrescriptionFromRecommendationRequest") } } }, responses: { "200": jsonResponse(ref("PrescriptionFromRecommendationResponse"), "Prescription created or reused") } } },
    "/api/v1/prescriptions/variable/from-recommendation": { post: { tags: ["operations"], summary: "Create variable-by-zone prescription from recommendation", requestBody: { required: true, content: { "application/json": { schema: ref("VariablePrescriptionCreateRequest") } } }, responses: { "200": jsonResponse(ref("VariablePrescriptionCreateResponse"), "Variable prescription created or reused") } } },
    "/api/v1/prescriptions/{prescription_id}": { get: { tags: ["operations"], summary: "Read prescription by id", parameters: [pathParam("prescription_id")], responses: { "200": jsonResponse(ref("PrescriptionReadResponse"), "Prescription detail") } } },
    "/api/v1/prescriptions/by-recommendation/{recommendation_id}": { get: { tags: ["operations"], summary: "Read prescription by recommendation id", parameters: [pathParam("recommendation_id")], responses: { "200": jsonResponse(ref("PrescriptionReadResponse"), "Prescription detail") } } },
    "/api/v1/prescriptions/{prescription_id}/submit-approval": { post: { tags: ["operations"], summary: "Submit prescription for approval", parameters: [pathParam("prescription_id")], requestBody: { required: false, content: { "application/json": { schema: ref("GenericTenantBody") } } }, responses: { "200": jsonResponse(ref("PrescriptionSubmitApprovalResponse"), "Prescription approval submitted") } } },

    "/api/v1/as-executed/health": { get: { tags: ["operations"], summary: "As-executed module health", responses: { "200": jsonResponse(ref("GenericOkResponse"), "As-executed module health") } } },
    "/api/v1/as-executed/from-receipt": { post: { tags: ["operations"], summary: "Create as-executed and as-applied from receipt", requestBody: { required: true, content: { "application/json": { schema: ref("AsExecutedFromReceiptRequest") } } }, responses: { "200": jsonResponse(ref("AsExecutedFromReceiptResponse"), "As-executed and as-applied created or reused") } } },
    "/api/v1/acceptance/from-evidence-artifacts": { post: { tags: ["operations"], summary: "Create acceptance result from formal evidence artifacts", security: [{ bearerAuth: [] }], requestBody: { required: true, content: { "application/json": { schema: ref("GenericOkResponse") } } }, responses: { "200": jsonResponse(ref("GenericOkResponse"), "Acceptance result recorded"), "400": jsonResponse(ref("GenericOkResponse"), "Invalid input"), "401": jsonResponse(ref("GenericOkResponse"), "Missing or invalid auth"), "403": jsonResponse(ref("GenericOkResponse"), "Forbidden"), "404": jsonResponse(ref("GenericOkResponse"), "Missing source record or evidence artifact"), "409": jsonResponse(ref("GenericOkResponse"), "Duplicate idempotency key"), "422": jsonResponse(ref("GenericOkResponse"), "Acceptance rejected") }, "x-geox-governance": { owner: "acceptance-service / evidence-service", audience: "operator", boundary: "official", auth_scope: "acceptance.evaluate", error_model: "GEOX_STANDARD_ERROR_ENVELOPE_V2", contract_ref: "docs/contracts/v2/EVIDENCE_AND_ACCEPTANCE_CONTRACT_V2.md", gate_maturity: "ci_enforced" } } },
    "/api/v1/water-response/verify-from-acceptance": { post: { tags: ["operations"], summary: "Verify post-execution root-zone water response from accepted execution", security: [{ bearerAuth: [] }], requestBody: { required: true, content: { "application/json": { schema: ref("GenericOkResponse") } } }, responses: { "200": jsonResponse(ref("GenericOkResponse"), "Water response verification recorded"), "400": jsonResponse(ref("GenericOkResponse"), "Invalid input"), "401": jsonResponse(ref("GenericOkResponse"), "Missing or invalid auth"), "403": jsonResponse(ref("GenericOkResponse"), "Forbidden"), "404": jsonResponse(ref("GenericOkResponse"), "Missing source record"), "409": jsonResponse(ref("GenericOkResponse"), "Duplicate idempotency key"), "422": jsonResponse(ref("GenericOkResponse"), "Verification rejected") }, "x-geox-governance": { owner: "water-response-service / acceptance-service", audience: "operator/agronomist", boundary: "official", auth_scope: "water_response.verify", error_model: "GEOX_STANDARD_ERROR_ENVELOPE_V2", contract_ref: "docs/contracts/v2/EVIDENCE_AND_ACCEPTANCE_CONTRACT_V2.md", gate_maturity: "ci_enforced" } } },
    "/api/v1/evidence-artifacts/from-as-executed": { post: { tags: ["operations"], summary: "Create evidence artifacts from as-executed record pointers", security: [{ bearerAuth: [] }], requestBody: { required: true, content: { "application/json": { schema: ref("GenericOkResponse") } } }, responses: { "200": jsonResponse(ref("GenericOkResponse"), "Evidence artifacts recorded"), "400": jsonResponse(ref("GenericOkResponse"), "Invalid input"), "401": jsonResponse(ref("GenericOkResponse"), "Missing or invalid auth"), "403": jsonResponse(ref("GenericOkResponse"), "Forbidden"), "404": jsonResponse(ref("GenericOkResponse"), "Missing as-executed record"), "409": jsonResponse(ref("GenericOkResponse"), "Duplicate idempotency key"), "422": jsonResponse(ref("GenericOkResponse"), "Evidence materialization rejected") }, "x-geox-governance": { owner: "evidence-service / act-service", audience: "operator/executor", boundary: "official", auth_scope: "evidence.artifact.write", error_model: "GEOX_STANDARD_ERROR_ENVELOPE_V2", contract_ref: "docs/contracts/v2/EVIDENCE_AND_ACCEPTANCE_CONTRACT_V2.md", gate_maturity: "ci_enforced" } } },
    "/api/v1/as-executed/from-ao-act-receipt-v1": { post: { tags: ["operations"], summary: "Create as-executed and as-applied from H41 AO-ACT receipt v1", security: [{ bearerAuth: [] }], requestBody: { required: true, content: { "application/json": { schema: ref("AsExecutedFromReceiptRequest") } } }, responses: { "200": jsonResponse(ref("AsExecutedFromReceiptResponse"), "H41 AO-ACT receipt normalized into as-executed and as-applied"), "400": jsonResponse(ref("GenericOkResponse"), "Invalid input"), "401": jsonResponse(ref("GenericOkResponse"), "Missing or invalid auth"), "403": jsonResponse(ref("GenericOkResponse"), "Forbidden"), "404": jsonResponse(ref("GenericOkResponse"), "Missing receipt or operation plan"), "409": jsonResponse(ref("GenericOkResponse"), "Duplicate or conflict rejection"), "422": jsonResponse(ref("GenericOkResponse"), "H41 eligibility rejection") }, "x-geox-governance": { owner: "act-service", audience: "operator", boundary: "official", auth_scope: "ao_act.receipt.write", error_model: "GEOX_STANDARD_ERROR_ENVELOPE_V2", contract_ref: "docs/contracts/v2/AO_ACT_AND_AO_SENSE_BOUNDARY_CONTRACT_V2.md", gate_maturity: "ci_enforced" } } },
    "/api/v1/as-executed/{as_executed_id}": { get: { tags: ["operations"], summary: "Read as-executed by id", parameters: [pathParam("as_executed_id"), queryParam("tenant_id", { type: "string" }, true), queryParam("project_id", { type: "string" }, true), queryParam("group_id", { type: "string" }, true)], responses: { "200": { description: "As-executed detail" } } } },
    "/api/v1/as-executed/by-task/{task_id}": { get: { tags: ["operations"], summary: "List as-executed by task", parameters: [pathParam("task_id"), queryParam("tenant_id", { type: "string" }, true), queryParam("project_id", { type: "string" }, true), queryParam("group_id", { type: "string" }, true)], responses: { "200": { description: "As-executed list by task" } } } },
    "/api/v1/as-executed/by-receipt/{receipt_id}": { get: { tags: ["operations"], summary: "List as-executed by receipt", parameters: [pathParam("receipt_id"), queryParam("tenant_id", { type: "string" }, true), queryParam("project_id", { type: "string" }, true), queryParam("group_id", { type: "string" }, true)], responses: { "200": { description: "As-executed list by receipt" } } } },
    "/api/v1/as-executed/by-prescription/{prescription_id}": { get: { tags: ["operations"], summary: "List as-executed and as-applied by prescription", parameters: [pathParam("prescription_id"), queryParam("tenant_id", { type: "string" }, true), queryParam("project_id", { type: "string" }, true), queryParam("group_id", { type: "string" }, true)], responses: { "200": { description: "As-executed and as-applied list by prescription" } } } },

    "/api/v1/roi-ledger/health": { get: { tags: ["operations"], summary: "ROI ledger module health", responses: { "200": jsonResponse(ref("GenericOkResponse"), "ROI ledger module health") } } },
    "/api/v1/roi-ledger/from-as-executed": { post: { tags: ["operations"], summary: "Generate ROI ledger entries from as-executed", requestBody: { required: true, content: { "application/json": { schema: ref("RoiLedgerFromAsExecutedRequest") } } }, responses: { "200": jsonResponse(ref("RoiLedgerFromAsExecutedResponse"), "ROI ledger entries created or reused") } } },

    "/api/v1/roi-ledger/formalize-from-acceptance": {
      post: {
        tags: ["operations"],
        summary: "Formalize ROI ledger rows from a formal acceptance result",
        security: [{ bearerAuth: [] }],
        requestBody: { required: true, content: { "application/json": { schema: ref("RoiLedgerFormalizeFromAcceptanceRequest") } } },
        responses: {
          "200": jsonResponse(ref("RoiLedgerFormalizeFromAcceptanceResponse"), "ROI ledger rows formalized from acceptance"),
          "400": jsonResponse({ type: "object", required: ["ok", "error"], properties: { ok: { type: "boolean", enum: [false] }, error: { type: "string", enum: ["MISSING_OPERATION_PLAN_ID", "MISSING_ACCEPTANCE_ID", "MISSING_AS_EXECUTED_ID"] } }, additionalProperties: false }, "Missing required formal ROI input"),
          "404": jsonResponse({ type: "object", required: ["ok", "error"], properties: { ok: { type: "boolean", enum: [false] }, error: { type: "string", enum: ["ACCEPTANCE_NOT_FOUND", "AS_EXECUTED_NOT_FOUND"] } }, additionalProperties: false }, "Formal ROI source record not found"),
          "422": jsonResponse({ type: "object", required: ["ok", "error"], properties: { ok: { type: "boolean", enum: [false] }, error: { type: "string", enum: ["ACCEPTANCE_VERDICT_NOT_PASS", "ACCEPTANCE_NOT_FORMAL", "FORMAL_EVIDENCE_NOT_PASSED", "CHAIN_VALIDATION_NOT_PASSED", "ROI_LEDGER_NOT_CREATED"] }, reason: { type: "string" } }, additionalProperties: false }, "Formal ROI gate rejected"),
          "500": jsonResponse({ type: "object", required: ["ok", "error"], properties: { ok: { type: "boolean", enum: [false] }, error: { type: "string", enum: ["INTERNAL_ERROR"] } }, additionalProperties: false }, "Internal error"),
        },
      },
    },
    "/api/v1/roi-ledger/by-as-executed/{as_executed_id}": { get: { tags: ["operations"], summary: "List ROI ledger entries by as-executed", parameters: [pathParam("as_executed_id"), queryParam("tenant_id", { type: "string" }, true), queryParam("project_id", { type: "string" }, true), queryParam("group_id", { type: "string" }, true)], responses: { "200": jsonResponse(ref("RoiLedgerFromAsExecutedResponse"), "ROI ledger entries by as-executed") } } },
    "/api/v1/roi-ledger/by-task/{task_id}": { get: { tags: ["operations"], summary: "List ROI ledger entries by task", parameters: [pathParam("task_id"), queryParam("tenant_id", { type: "string" }, true), queryParam("project_id", { type: "string" }, true), queryParam("group_id", { type: "string" }, true)], responses: { "200": jsonResponse(ref("RoiLedgerFromAsExecutedResponse"), "ROI ledger entries by task") } } },
    "/api/v1/roi-ledger/by-prescription/{prescription_id}": { get: { tags: ["operations"], summary: "List ROI ledger entries by prescription", parameters: [pathParam("prescription_id"), queryParam("tenant_id", { type: "string" }, true), queryParam("project_id", { type: "string" }, true), queryParam("group_id", { type: "string" }, true)], responses: { "200": jsonResponse(ref("RoiLedgerFromAsExecutedResponse"), "ROI ledger entries by prescription") } } },
    "/api/v1/roi-ledger/by-field/{field_id}": { get: { tags: ["operations"], summary: "List ROI ledger entries by field", parameters: [pathParam("field_id"), queryParam("tenant_id", { type: "string" }, true), queryParam("project_id", { type: "string" }, true), queryParam("group_id", { type: "string" }, true)], responses: { "200": jsonResponse(ref("RoiLedgerFromAsExecutedResponse"), "ROI ledger entries by field") } } },
    "/api/v1/acceptance/evaluate": {
      post: {
        tags: ["acceptance"],
        summary: "Evaluate acceptance for an AO-ACT task",
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["tenant_id", "project_id", "group_id", "act_task_id"],
                properties: {
                  tenant_id: { type: "string" },
                  project_id: { type: "string" },
                  group_id: { type: "string" },
                  act_task_id: { type: "string" }
                }
              }
            }
          }
        },
        responses: {
          "200": {
            description: "Acceptance evaluation result",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    ok: { type: "boolean" },
                    result: { type: "string" },
                    verdict: { type: "string" },
                    acceptance_skill_id: { type: "string" },
                    metrics: { oneOf: [{ type: "object" }, { $ref: "#/components/schemas/VariableAcceptanceMetricsV1" }] }
                  }
                }
              }
            }
          }
        }
      }
    },
    "/api/v1/security/audit-events": {
      get: {
        tags: ["security"],
        summary: "List security audit events",
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: "tenant_id", in: "query", schema: { type: "string" } },
          { name: "project_id", in: "query", schema: { type: "string" } },
          { name: "group_id", in: "query", schema: { type: "string" } },
          { name: "actor_id", in: "query", schema: { type: "string" } },
          { name: "token_id", in: "query", schema: { type: "string" } },
          { name: "action", in: "query", schema: { type: "string" } },
          { name: "target_type", in: "query", schema: { type: "string" } },
          { name: "target_id", in: "query", schema: { type: "string" } },
          { name: "field_id", in: "query", schema: { type: "string" } },
          { name: "result", in: "query", schema: { $ref: "#/components/schemas/SecurityAuditResultV1" } },
          { name: "limit", in: "query", schema: { type: "integer", minimum: 1, maximum: 500 } }
        ],
        responses: {
          "200": {
            description: "Security audit events",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["ok", "items"],
                  properties: {
                    ok: { type: "boolean" },
                    items: { type: "array", items: { $ref: "#/components/schemas/SecurityAuditEventV1" } }
                  }
                }
              }
            }
          }
        }
      }
    },
    "/api/v1/fail-safe/events": {
      get: {
        tags: ["security"],
        summary: "List fail-safe events",
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: "tenant_id", in: "query", schema: { type: "string" } },
          { name: "project_id", in: "query", schema: { type: "string" } },
          { name: "group_id", in: "query", schema: { type: "string" } }
        ],
        responses: {
          "200": {
            description: "Fail-safe events",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["ok", "items"],
                  properties: {
                    ok: { type: "boolean" },
                    items: { type: "array", items: { $ref: "#/components/schemas/FailSafeEventV1" } }
                  }
                }
              }
            }
          }
        }
      }
    },
    "/api/v1/manual-takeovers": {
      get: {
        tags: ["security"],
        summary: "List manual takeover records",
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: "tenant_id", in: "query", schema: { type: "string" } },
          { name: "project_id", in: "query", schema: { type: "string" } },
          { name: "group_id", in: "query", schema: { type: "string" } }
        ],
        responses: {
          "200": {
            description: "Manual takeover records",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["ok", "items"],
                  properties: {
                    ok: { type: "boolean" },
                    items: { type: "array", items: { $ref: "#/components/schemas/ManualTakeoverV1" } }
                  }
                }
              }
            }
          }
        }
      }
    },

    "/api/v1/customer/fields": {
      get: {
        tags: ["customer"],
        summary: "List customer-scoped fields (official facade)",
        security: [{ bearerAuth: [] }],
        responses: { "200": jsonResponse(ref("CustomerFieldsListResponseV1"), "Customer fields list") }
      }
    },

    "/api/v1/customer/fields/{field_id}/confirmed-twin-summary": {
      get: {
        tags: ["customer"],
        summary: "Read customer confirmed twin summary",
        security: [{ bearerAuth: [] }],
        parameters: [{ name: "field_id", in: "path", required: true, schema: { type: "string" } }],
        responses: { "200": { description: "Customer confirmed twin summary" } }
      }
    },

    "/api/v1/customer/fields/{fieldId}/geometry": {
      get: {
        tags: ["customer"],
        summary: "Read customer field geometry",
        security: [{ bearerAuth: [] }],
        parameters: [{ name: "fieldId", in: "path", required: true, schema: { type: "string" } }],
        responses: { "200": { description: "Customer field geometry" } }
      }
    },
    "/api/v1/weather/history": {
      get: {
        tags: ["sensing"],
        summary: "Read weather rainfall history by field/time window",
        parameters: [
          { name: "field_id", in: "query", required: true, schema: { type: "string" } },
          { name: "from", in: "query", required: true, schema: { type: "string", format: "date-time" } },
          { name: "to", in: "query", required: true, schema: { type: "string", format: "date-time" } }
        ],
        responses: { "200": { description: "Weather history envelope" } }
      }
    },
    "/api/v1/weather/forecast": {
      get: {
        tags: ["sensing"],
        summary: "Read weather rainfall forecast by field",
        parameters: [
          { name: "field_id", in: "query", required: true, schema: { type: "string" } }
        ],
        responses: { "200": { description: "Weather forecast envelope" } }
      }
    },
    "/api/v1/customer/operations": {
      get: {
        tags: ["customer"],
        summary: "List customer-scoped operations (official facade)",
        security: [{ bearerAuth: [] }],
        responses: { "200": jsonResponse(ref("CustomerOperationsListResponseV1"), "Customer operations list") }
      }
    },
    "/api/v1/customer/reports": {
      get: {
        tags: ["customer"],
        summary: "List customer report entries (official facade)",
        security: [{ bearerAuth: [] }],
        responses: { "200": jsonResponse(ref("CustomerReportsListResponseV1"), "Customer reports list") }
      }
    },
    "/api/v1/devices": { post: { tags: ["devices"], summary: "Register or upsert device", requestBody: { required: true, content: { "application/json": { schema: ref("DeviceUpsertRequest") } } }, responses: { "200": jsonResponse(ref("DeviceUpsertResponse"), "Device upsert result") } }, get: { tags: ["devices"], summary: "List devices", responses: { "200": jsonResponse(ref("DevicesListResponse"), "Devices list") } } },
    "/api/v1/devices/{device_id}": { get: { tags: ["devices"], summary: "Read device detail", parameters: [pathParam("device_id")], responses: { "200": jsonResponse(ref("DeviceDetailResponse"), "Device detail") } }, post: { tags: ["devices"], summary: "Update device metadata", parameters: [pathParam("device_id")], requestBody: { required: true, content: { "application/json": { schema: ref("DeviceUpsertRequest") } } }, responses: { "200": jsonResponse(ref("DeviceUpsertResponse"), "Device updated") } } },
    "/api/v1/devices/{device_id}/capabilities": { get: { tags: ["devices"], summary: "Read device capabilities", parameters: [pathParam("device_id")], responses: { "200": jsonResponse(ref("DeviceCapabilitiesResponse"), "Device capabilities") } }, put: { tags: ["devices"], summary: "Update device capabilities", parameters: [pathParam("device_id")], requestBody: { required: true, content: { "application/json": { schema: ref("DeviceCapabilitiesRequest") } } }, responses: { "200": jsonResponse(ref("DeviceCapabilitiesResponse"), "Device capabilities updated") } } },
    "/api/v1/devices/{device_id}/heartbeat": { post: { tags: ["telemetry"], summary: "Write a device heartbeat", parameters: [pathParam("device_id")], requestBody: { required: false, content: { "application/json": { schema: ref("HeartbeatRequest") } } }, responses: { "200": jsonResponse(ref("GenericOkResponse"), "Heartbeat accepted") } } },
    "/api/v1/devices/{device_id}/console": { get: { tags: ["devices"], summary: "Read device console view", parameters: [pathParam("device_id")], responses: { "200": jsonResponse(ref("DeviceConsoleResponse"), "Device console view") } } },
    "/api/v1/devices/{device_id}/control-plane": { get: { tags: ["devices"], summary: "Read device control-plane view", parameters: [pathParam("device_id")], responses: { "200": jsonResponse(ref("DeviceControlPlaneResponse"), "Device control-plane view") } } },
    "/api/v1/devices/onboarding/register": { post: { tags: ["devices"], summary: "Register device onboarding flow", requestBody: { required: true, content: { "application/json": { schema: ref("DeviceUpsertRequest") } } }, responses: { "200": jsonResponse(ref("DeviceUpsertResponse"), "Device onboarding registration result") } } },
    "/api/v1/devices/register": { post: { tags: ["devices"], summary: "Register device (compatibility v1 alias)", requestBody: { required: true, content: { "application/json": { schema: ref("DeviceUpsertRequest") } } }, responses: { "200": jsonResponse(ref("DeviceUpsertResponse"), "Device registration result") } } },
    "/api/v1/devices/{device_id}/credentials": { post: { tags: ["devices"], summary: "Issue device credential", parameters: [pathParam("device_id")], requestBody: { required: false, content: { "application/json": { schema: ref("DeviceCredentialIssueRequest") } } }, responses: { "200": jsonResponse(ref("DeviceCredentialIssueResponse"), "Device credential issued") } } },
    "/api/v1/devices/{device_id}/credentials/{credential_id}/revoke": { post: { tags: ["devices"], summary: "Revoke device credential", parameters: [pathParam("device_id"), pathParam("credential_id")], requestBody: { required: false, content: { "application/json": { schema: ref("DeviceCredentialRevokeRequest") } } }, responses: { "200": jsonResponse(ref("DeviceCredentialRevokeResponse"), "Device credential revoked") } } },
    "/api/v1/devices/{device_id}/skill-bindings/reconcile": { post: { tags: ["devices"], summary: "Reconcile device skill bindings", parameters: [pathParam("device_id")], requestBody: { required: false, content: { "application/json": { schema: ref("DeviceSkillBindingsReconcileRequest") } } }, responses: { "200": jsonResponse(ref("DeviceSkillBindingsReconcileResponse"), "Device skill bindings reconciled") } } },
    "/api/v1/devices/{device_id}/onboarding-status": { get: { tags: ["devices"], summary: "Read device onboarding status", parameters: [pathParam("device_id")], responses: { "200": jsonResponse(ref("DeviceOnboardingStatusResponse"), "Device onboarding status") } } },
    "/api/v1/sense/task": { post: { tags: ["operations"], summary: "Create sensing task", requestBody: { required: true, content: { "application/json": { schema: ref("SenseTaskRequest") } } }, responses: { "200": jsonResponse(ref("SenseTaskResponse"), "Sensing task created") } } },
    "/api/v1/sense/receipt": { post: { tags: ["operations"], summary: "Submit sensing receipt", requestBody: { required: true, content: { "application/json": { schema: ref("SenseReceiptRequest") } } }, responses: { "200": jsonResponse(ref("SenseReceiptResponse"), "Sensing receipt accepted") } } },
    "/api/v1/sense/tasks": { get: { tags: ["operations"], summary: "List sensing tasks", responses: { "200": jsonResponse(ref("SenseTasksResponse"), "Sensing tasks") } } },
    "/api/v1/sense/receipts": { get: { tags: ["operations"], summary: "List sensing receipts", responses: { "200": jsonResponse(ref("SenseReceiptsResponse"), "Sensing receipts") } } },
    "/api/v1/sense/next-task": { get: { tags: ["operations"], summary: "Read next sensing task", responses: { "200": jsonResponse(ref("SenseNextTaskResponse"), "Next sensing task") } } },
    "/api/v1/skills/bindings": { get: { tags: ["operations"], summary: "Read effective skill bindings", responses: { "200": jsonResponse(ref("SkillBindingsResponse"), "Skill bindings") } }, post: { tags: ["operations"], summary: "Create skill binding", requestBody: { required: true, content: { "application/json": { schema: ref("SkillBindingCreateRequest") } } }, responses: { "201": jsonResponse(ref("SkillBindingWriteResponse"), "Skill binding created") } } },
    "/api/v1/skills/bindings/override": { post: { tags: ["operations"], summary: "Append override-only skill binding", requestBody: { required: true, content: { "application/json": { schema: ref("SkillBindingOverrideRequest") } } }, responses: { "201": jsonResponse(ref("SkillBindingWriteResponse"), "Skill binding override appended") } } },
  });

  Object.assign(spec.paths as Record<string, unknown>, SALES_CRITICAL_OPENAPI_PATHS_V1);
  Object.assign(spec.components.schemas as Record<string, unknown>, SALES_CRITICAL_OPENAPI_SCHEMAS_V1);
  applySalesCriticalOpenApiGovernanceDefaultsV1(spec);

  return spec;
}

export function registerOpenApiV1Routes(app: FastifyInstance) { // Register OpenAPI export route.
  app.get("/api/v1/openapi.json", async (_req, reply) => { // Serve OpenAPI JSON.
    return reply.send(buildOpenApiSpec()); // Return JSON object directly.
  }); // End route.
} // End register.
