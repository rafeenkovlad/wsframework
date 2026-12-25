interface RpcError {
  field?: string;
  message: string;
}

interface RpcResponse<T = unknown> {
  id: number;
  response?: string;
  fromMethod?: string;
  result?: T;
  error?: { code: number; message: string };
  errors?: RpcError[];
}

async function rpc<T>(baseUrl: string, method: string, params: Record<string, unknown> = {}, apiKey?: string): Promise<T> {
  // In dev, proxy all queue requests through Vite to avoid CORS
  const url = import.meta.env.DEV ? `/queue-api/${encodeURIComponent(baseUrl)}` : baseUrl;
  const body = JSON.stringify({ id: 1, method, params });
  const headers: Record<string, string> = {
    "Content-Type": "application/json; charset=utf-8",
  };
  if (apiKey) headers["x-api-key"] = apiKey;
  const res = await fetch(url, {
    method: "POST",
    headers,
    body,
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${res.statusText}`);
  const data: RpcResponse<T> = await res.json();
  if (data.error) throw new Error(`RPC Error: ${data.error.message}`);
  if (data.errors && data.errors.length > 0) {
    const msg = data.errors.map(e => e.message).join("; ");
    throw new Error(msg);
  }
  return data.result as T;
}

export interface StageError {
  message: string;
  at?: string;
}

export interface BrowserlessJobStage {
  url?: string;
  format?: string;
  viewportWidth?: number;
  viewportHeight?: number;
  outputPath?: string;
  errors?: StageError[];
  [key: string]: unknown;
}

export interface S3UploadStage {
  s3Key?: string;
  errors?: StageError[];
  [key: string]: unknown;
}

export interface CleanupStage {
  [key: string]: unknown;
}

export interface BrowserlessJob {
  jobId: string;
  status: string;
  s3Bucket?: string;
  outputS3Prefix?: string;
  retryCount?: number;
  maxRetries?: number;
  createdAt?: string;
  updatedAt?: string;
  startedAt?: string;
  finishedAt?: string;
  browserlessJob?: BrowserlessJobStage;
  s3Upload?: S3UploadStage;
  cleanup?: CleanupStage;
  error?: string;
  lastError?: string;
  errorMessage?: string;
  [key: string]: unknown;
}

export interface BrowserlessQueueStats {
  totalJobs: number;
  byStatus: Record<string, number>;
  streams?: Record<string, { messages: number; bytes: number; firstSeq: number; lastSeq: number }>;
  consumer?: { pending: number; ackFloor: number };
  workers?: { configured: number; busy: number; idle: number };
  [key: string]: unknown;
}

export interface ListJobsResult {
  jobs: BrowserlessJob[];
  total: number;
  limit?: number;
  offset?: number;
}

/** Extract the most relevant error message from a BrowserlessJob */
export function getBrowserlessJobError(job: BrowserlessJob): string {
  const stageErrors: StageError[] = [
    ...(job.browserlessJob?.errors || []),
    ...(job.s3Upload?.errors || []),
  ];
  if (stageErrors.length > 0) {
    return stageErrors.map(e => e.message).join("; ");
  }
  return job.lastError || job.error || job.errorMessage || "";
}

export const browserlessQueue = {
  processBrowserless(baseUrl: string, params: {
    url: string;
    outputS3Prefix: string;
    s3Bucket?: string;
    format?: string;
    viewportWidth?: number;
    viewportHeight?: number;
    maxRetries?: number;
  }, apiKey?: string) {
    return rpc<{ jobId: string; status: string }>(baseUrl, "BrowserlessQueue.ProcessBrowserlessCallback", params, apiKey);
  },

  getJobStatus(baseUrl: string, jobId: string, apiKey?: string) {
    return rpc<BrowserlessJob>(baseUrl, "BrowserlessQueue.GetJobStatus", { jobId }, apiKey);
  },

  listJobs(baseUrl: string, params: { status?: string; limit?: number; offset?: number; sortOrder?: string } = {}, apiKey?: string) {
    return rpc<ListJobsResult>(baseUrl, "BrowserlessQueue.ListJobs", params, apiKey);
  },

  getQueueStats(baseUrl: string, apiKey?: string) {
    return rpc<BrowserlessQueueStats>(baseUrl, "BrowserlessQueue.GetQueueStats", {}, apiKey);
  },

  cancelJob(baseUrl: string, jobId: string, apiKey?: string) {
    return rpc<{ jobId: string; cancelled: boolean }>(baseUrl, "BrowserlessQueue.CancelJob", { jobId }, apiKey);
  },

  restartJob(baseUrl: string, jobId: string, apiKey?: string) {
    return rpc<{ jobId: string; restarted: boolean; status: string }>(baseUrl, "BrowserlessQueue.RestartJob", { jobId }, apiKey);
  },

  deleteJob(baseUrl: string, jobId: string, apiKey?: string) {
    return rpc<{ jobId: string; deleted: boolean }>(baseUrl, "BrowserlessQueue.DeleteJob", { jobId }, apiKey);
  },

  purgeCompleted(baseUrl: string, apiKey?: string) {
    return rpc<{ purged: number }>(baseUrl, "BrowserlessQueue.PurgeCompleted", {}, apiKey);
  },

  purgeAll(baseUrl: string, apiKey?: string) {
    return rpc<{ purged: number }>(baseUrl, "BrowserlessQueue.PurgeAll", {}, apiKey);
  },

  listFailedJobs(baseUrl: string, limit = 20, apiKey?: string) {
    return rpc<{ jobs: BrowserlessJob[]; total: number }>(baseUrl, "BrowserlessQueue.ListFailedJobs", { limit }, apiKey);
  },

  getMethodDoc(baseUrl: string, methodName?: string, apiKey?: string) {
    const params: Record<string, unknown> = methodName ? { getMethodByName: methodName } : {};
    return rpc<unknown>(baseUrl, "Doc", params, apiKey);
  },
};
