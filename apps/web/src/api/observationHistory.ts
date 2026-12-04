import { apiRequestWithPolicy } from "./client";
import { observationHistoryPath, parseObservationPage, type ObservationPage } from "./observationHistoryContract";

// Never use the shared URL-only in-flight dedupe for customer observation reads.
export async function readObservationHistory(fieldRef: string, cursor: string | null): Promise<ObservationPage> {
  const response = await apiRequestWithPolicy<unknown>(
    observationHistoryPath(fieldRef, cursor),
    { method: "GET", cache: "no-store" },
    { allowedStatuses: [400, 404, 409, 503], dedupe: false, timeoutMs: 15000 },
  );
  if (!response.ok) throw new Error("OBSERVATION_HISTORY_READ_UNAVAILABLE");
  return parseObservationPage(response.data, fieldRef);
}
