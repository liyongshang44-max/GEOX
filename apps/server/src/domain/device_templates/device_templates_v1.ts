import { TELEMETRY_METRIC_CATALOG_V1, isTelemetryMetricNameV1, type TelemetryMetricNameV1 } from "@geox/contracts";

export type DeviceObservationMetricDescriptorV1 = { metric: TelemetryMetricNameV1; label: string; group: "weather" | "soil" | "water" | "other"; unit: string };
const metric = (code: TelemetryMetricNameV1, label: string, group: DeviceObservationMetricDescriptorV1["group"]): DeviceObservationMetricDescriptorV1 =>
  ({metric: code, label, group, unit: TELEMETRY_METRIC_CATALOG_V1[code].unit});

// Existing pre-template manager display compatibility only. No new metric can
// enter via this lane; a registered template must use its active Skill binding.
export const LEGACY_MANAGER_OBSERVATION_DESCRIPTORS_V1 = [
  metric("air_temperature", "气温", "weather"),
  metric("air_humidity", "空气湿度", "weather"),
  metric("soil_moisture", "土壤体积含水率", "soil"),
  metric("soil_temperature", "土温", "soil"),
  metric("water_flow_rate", "供水流量", "water"),
] as const;

export type DeviceTemplateSkillBindingV1 = {
  skill_id: string;
  version: string;
  category: "OBSERVABILITY" | "AGRONOMY";
  trigger_stage: "before_recommendation" | "after_recommendation";
};

export type DeviceTemplateV1 = {
  template_code:string;
  // Isolated resource-only installation, not scientific observation.
  simulated_resource_role?:'SEED_STOCK'|'N_STOCK'|'P_STOCK';
  simulated_review_source?:true;
  capabilities: string[];
  observation_descriptor_version: string;
  observation_metrics: readonly DeviceObservationMetricDescriptorV1[];
  required_observation_skills: DeviceTemplateSkillBindingV1[];
  default_inference_skills: DeviceTemplateSkillBindingV1[];
  simulator_profile: {
    profile_code: string;
  };
};

export const DEVICE_TEMPLATES_V1: Record<string, DeviceTemplateV1> = {
  simulated_review_source:{
    template_code:'simulated_review_source',simulated_review_source:true,
    observation_descriptor_version:'simulated-review-source-v1',observation_metrics:[],
    capabilities:['simulated_review_observation'],required_observation_skills:[],default_inference_skills:[],
    simulator_profile:{profile_code:'SIMULATED_REVIEW_ONLY_V1'},
  },
  simulated_seed_drill: {
    template_code:'simulated_seed_drill',simulated_resource_role:'SEED_STOCK',
    observation_descriptor_version:'simulated-resource-v1',observation_metrics:[],
    capabilities:['simulated_resource'],required_observation_skills:[],default_inference_skills:[],
    simulator_profile:{profile_code:'SIMULATED_RESOURCE_ONLY_V1'},
  },
  simulated_fertilizer_applicator: {
    template_code:'simulated_fertilizer_applicator',simulated_resource_role:'N_STOCK',
    observation_descriptor_version:'simulated-resource-v1',observation_metrics:[],
    capabilities:['simulated_resource'],required_observation_skills:[],default_inference_skills:[],
    simulator_profile:{profile_code:'SIMULATED_RESOURCE_ONLY_V1'},
  },
  // Separate product stock identity; not a nitrogen alias or a method/
  // action qualification. Existing template lock permits simulator only.
  simulated_phosphorus_applicator: {
    template_code:'simulated_phosphorus_applicator',simulated_resource_role:'P_STOCK',
    observation_descriptor_version:'simulated-resource-v1',observation_metrics:[],
    capabilities:['simulated_resource'],required_observation_skills:[],default_inference_skills:[],
    simulator_profile:{profile_code:'SIMULATED_RESOURCE_ONLY_V1'},
  },
  soil_probe: {
    template_code: "soil_probe",
    observation_descriptor_version: "v1",
    observation_metrics: [metric("soil_moisture", "土壤体积含水率", "soil"), metric("soil_temperature", "土温", "soil"), metric("soil_ec", "土壤电导率", "soil"), metric("soil_ph", "土壤酸碱度", "soil"), metric("soil_salinity_index", "土壤盐度指数", "soil")],
    capabilities: ["sensing", "soil"],
    required_observation_skills: [
      {
        skill_id: "sensor_quality_inference_v1",
        version: "v1",
        category: "OBSERVABILITY",
        trigger_stage: "before_recommendation",
      },
    ],
    default_inference_skills: [
      {
        skill_id: "fertility_inference_v1",
        version: "v1",
        category: "AGRONOMY",
        trigger_stage: "before_recommendation",
      },
    ],
    simulator_profile: {
      profile_code: "soil_probe_default_v1",
    },
  },
  ambient_node: {
    template_code: "ambient_node",
    observation_descriptor_version: "v1",
    observation_metrics: [metric("air_temperature", "气温", "weather"), metric("air_humidity", "空气湿度", "weather"), metric("light_lux", "光照强度", "weather")],
    capabilities: ["sensing", "ambient"],
    required_observation_skills: [
      {
        skill_id: "sensor_quality_inference_v1",
        version: "v1",
        category: "OBSERVABILITY",
        trigger_stage: "before_recommendation",
      },
    ],
    default_inference_skills: [
      {
        skill_id: "canopy_temperature_inference_v1",
        version: "v1",
        category: "AGRONOMY",
        trigger_stage: "before_recommendation",
      },
    ],
    simulator_profile: {
      profile_code: "ambient_node_default_v1",
    },
  },
  image_camera: {
    template_code: "image_camera",
    observation_descriptor_version: "v1",
    observation_metrics: [metric("canopy_temperature", "冠层温度", "other")],
    capabilities: ["sensing", "camera"],
    required_observation_skills: [
      {
        skill_id: "sensor_quality_inference_v1",
        version: "v1",
        category: "OBSERVABILITY",
        trigger_stage: "before_recommendation",
      },
    ],
    default_inference_skills: [
      {
        skill_id: "canopy_temperature_inference_v1",
        version: "v1",
        category: "AGRONOMY",
        trigger_stage: "before_recommendation",
      },
    ],
    simulator_profile: {
      profile_code: "image_camera_default_v1",
    },
  },
  flow_meter: {
    template_code: "flow_meter",
    observation_descriptor_version: "v1",
    observation_metrics: [metric("water_flow_rate", "供水流量", "water"), metric("inlet_flow_lpm", "进水流量", "water"), metric("outlet_flow_lpm", "出水流量", "water")],
    capabilities: ["metering", "flow"],
    required_observation_skills: [
      {
        skill_id: "sensor_quality_inference_v1",
        version: "v1",
        category: "OBSERVABILITY",
        trigger_stage: "before_recommendation",
      },
    ],
    default_inference_skills: [
      {
        skill_id: "water_flow_inference_v1",
        version: "v1",
        category: "AGRONOMY",
        trigger_stage: "before_recommendation",
      },
    ],
    simulator_profile: {
      profile_code: "flow_meter_default_v1",
    },
  },
  pressure_gauge: {
    template_code: "pressure_gauge",
    observation_descriptor_version: "v1",
    observation_metrics: [metric("water_pressure", "水压", "water"), metric("pressure_drop_kpa", "管路压差", "water")],
    capabilities: ["metering", "pressure"],
    required_observation_skills: [
      {
        skill_id: "sensor_quality_inference_v1",
        version: "v1",
        category: "OBSERVABILITY",
        trigger_stage: "before_recommendation",
      },
    ],
    default_inference_skills: [
      {
        skill_id: "water_flow_inference_v1",
        version: "v1",
        category: "AGRONOMY",
        trigger_stage: "before_recommendation",
      },
    ],
    simulator_profile: {
      profile_code: "pressure_gauge_default_v1",
    },
  },
};

export const DEFAULT_DEVICE_TEMPLATE_CODE_V1 = "soil_probe";

export function listDeviceTemplates(): DeviceTemplateV1[] {
  return Object.values(DEVICE_TEMPLATES_V1);
}

export function getDeviceTemplateOrThrow(template_code: string): DeviceTemplateV1 {
  const normalized = String(template_code ?? "").trim();
  const template = DEVICE_TEMPLATES_V1[normalized];
  if (!template) throw new Error(`UNKNOWN_DEVICE_TEMPLATE_CODE:${normalized || "<empty>"}`);
  return template;
}

export function resolveDeviceTemplateV1(templateCode?: string | null): DeviceTemplateV1 {
  const normalized = String(templateCode ?? DEFAULT_DEVICE_TEMPLATE_CODE_V1).trim() || DEFAULT_DEVICE_TEMPLATE_CODE_V1;
  return getDeviceTemplateOrThrow(normalized);
}

// Data-only professional template package. Device identity, protocol ingress,
// physical QC and authorization remain independent. New models may compose
// existing reviewed telemetry metrics; arbitrary metric/unit/algorithm claims
// cannot enter this lane. New physics still requires an approved adapter.
export const DEVICE_TEMPLATE_CAPABILITY_V1="MANAGER_DEVICE_TEMPLATE_V1";
export type RegisteredDeviceTemplateDescriptorV1={template_code:string;label:string;metrics:{metric:TelemetryMetricNameV1;label:string;group:DeviceObservationMetricDescriptorV1["group"]}[]};
export type RegisteredDeviceTemplateRefV1={skill_id:string;version:string;definition_fact_id:string;binding_fact_id:string;active_since_ms:number};
export type ResolvedDeviceTemplateV1=DeviceTemplateV1 & {registry_ref?:RegisteredDeviceTemplateRefV1};
const templateCode=(v:unknown):v is string=>typeof v==="string"&&/^[a-z][a-z0-9_-]{0,63}$/.test(v);
const label=(v:unknown):v is string=>typeof v==="string"&&v.trim()===v&&v.length>0&&v.length<=80&&!/[\x00-\x1f\x7f]/u.test(v);
export function isNewDeviceTemplateCodeV1(v:unknown):v is string{return templateCode(v)&&!Object.hasOwn(DEVICE_TEMPLATES_V1,v);}
export function parseRegisteredDeviceTemplateV1(input:unknown,code:string):RegisteredDeviceTemplateDescriptorV1|null{
 if(!isNewDeviceTemplateCodeV1(code)||!input||typeof input!=="object"||Array.isArray(input))return null;
 const v=input as Record<string,unknown>;
 if(Object.keys(v).length!==3||v.template_code!==code||!label(v.label)||!Array.isArray(v.metrics)||v.metrics.length<1||v.metrics.length>16)return null;
 const groups=["weather","soil","water","other"];
 const metrics:RegisteredDeviceTemplateDescriptorV1["metrics"]=[];
 for(const raw of v.metrics){
  if(!raw||typeof raw!=="object"||Array.isArray(raw)||Object.keys(raw).length!==3||!isTelemetryMetricNameV1(raw.metric)||!label(raw.label)||!groups.includes(raw.group)||metrics.some(m=>m.metric===raw.metric))return null;
  // Group comes from the approved metric rather than a caller who could turn
  // pressure into weather/soil evidence by relabeling it. Unknown groups are
  // never claimed as a scientific input; they appear only in device display.
  const known=Object.values(DEVICE_TEMPLATES_V1).flatMap(t=>t.observation_metrics).find(x=>x.metric===raw.metric);
  const group=known?.group??"other";
  if(raw.group!==group)return null;
  metrics.push({metric:raw.metric,label:raw.label,group});
 }
 return {template_code:code,label:v.label,metrics};
}
export function materializeRegisteredDeviceTemplateV1(descriptor:RegisteredDeviceTemplateDescriptorV1,ref:RegisteredDeviceTemplateRefV1):ResolvedDeviceTemplateV1{
 return {template_code:descriptor.template_code,observation_descriptor_version:ref.version,observation_metrics:descriptor.metrics.map(m=>metric(m.metric,m.label,m.group)),
  capabilities:["sensing","registered_observation"],required_observation_skills:[{skill_id:"sensor_quality_inference_v1",version:"v1",category:"OBSERVABILITY",trigger_stage:"before_recommendation"}],default_inference_skills:[],simulator_profile:{profile_code:"REGISTERED_REAL_ONLY"},registry_ref:ref};
}
