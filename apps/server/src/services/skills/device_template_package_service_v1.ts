import {z} from 'zod';
const id=z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/);
const common={schema:z.literal('geox.manager.device-template-package.v1'),scope:z.object({tenant_id:z.string().min(1),project_id:z.string().min(1),group_id:z.string().min(1)}).strict(),template_code:z.string().regex(/^[a-z][a-z0-9_-]{0,63}$/),version:id,expected_binding_fact_id:z.string().min(1).nullable(),reason:z.string().trim().min(1).max(1000)};
export const ManagerDeviceTemplatePackageRequestV1Schema=z.discriminatedUnion('action',[
 z.object({...common,action:z.literal('install'),descriptor:z.object({template_code:common.template_code,label:z.string(),metrics:z.array(z.object({metric:id,label:z.string(),group:z.enum(['weather','soil','water','other'])}).strict()).min(1).max(16)}).strict()}).strict(),
 z.object({...common,action:z.literal('disable')}).strict()
]);
export type ManagerDeviceTemplatePackageRequestV1=z.infer<typeof ManagerDeviceTemplatePackageRequestV1Schema>;
