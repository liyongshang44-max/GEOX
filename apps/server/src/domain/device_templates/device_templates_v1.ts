import { TELEMETRY_METRIC_CATALOG_V1, type TelemetryMetricNameV1 } from "@geox/contracts";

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
  template_code: string;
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
