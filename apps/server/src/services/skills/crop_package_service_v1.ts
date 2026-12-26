import { z } from "zod";

const identifier = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/);
const scope = z.object({ tenant_id: z.string().min(1), project_id: z.string().min(1), group_id: z.string().min(1) }).strict();
const methodRefs = z.object({thermal_method_id:identifier.nullable(),reviewed_sowing_adapter:identifier.nullable(),production_science_adapter:identifier.nullable()}).strict();
const common = { schema: z.literal("geox.manager.crop-package.v1"), scope, crop_code: identifier, version: identifier, expected_binding_fact_id: z.string().min(1).nullable(), reason: z.string().trim().min(1).max(1000) };
export const ManagerCropPackageRequestV1Schema = z.discriminatedUnion("action", [
  z.object({ ...common, action: z.literal("install"), descriptor: z.object({ crop_code: identifier, label: z.string(), products: z.array(z.object({ product_type: identifier, label: z.string() }).strict()).min(1).max(16),methods:methodRefs.optional() }).strict() }).strict(),
  z.object({ ...common, action: z.literal("disable") }).strict(),
]);
export type ManagerCropPackageRequestV1 = z.infer<typeof ManagerCropPackageRequestV1Schema>;
export class CropPackageErrorV1 extends Error {
  constructor(readonly status: 400|403|404|409, message: string) { super(message); }
}
