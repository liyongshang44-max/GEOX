// Shared depth conversion; callers own source qualification and resource checks.
export function grossDepthFromNetV1(netDepthMm, applicationEfficiency) {
  return Math.round((netDepthMm / applicationEfficiency) * 1000) / 1000;
}
