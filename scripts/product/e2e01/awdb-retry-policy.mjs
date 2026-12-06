// Bounded retry policy for the two-cycle Cook TEST_ONLY AWDB acceptance runner.
// Long-running watch mode retains its existing host-managed retry cadence.
export function classifyAwdbTransportFailureV1(error,{watch,retry_count}){
 const message=String(error);
 const transient=/fetch failed|ETIMEDOUT|timeout/i.test(message)||/AWDB_HTTP_STATUS:(408|425|429|500|502|503|504)\\b/.test(message);
 if(!transient)return {classification:'PROCESS_FATAL',retry_count};
 if(watch)return {classification:'RETRYABLE',retry_count};
 if(retry_count<1)return {classification:'RETRYABLE',retry_count:retry_count+1};
 return {classification:'PROCESS_FATAL',retry_count};
}
