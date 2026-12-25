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

export interface S3DownloadStage {
  inputFile?: string;
  errors?: StageError[];
  [key: string]: unknown;
}

export interface FfmpegJobStage {
  outputFile?: string;
  localHlsDir?: string;
  playlistFile?: string;
  segmentCount?: number;
  progress?: number;
  options?: Record<string, unknown>;
  errors?: StageError[];
  [key: string]: unknown;
}

export interface S3UploadStage {
  playlistS3Key?: string;
  errors?: StageError[];
  [key: string]: unknown;
}

export interface CleanupStage {
  [key: string]: unknown;
}

export interface Job {
  jobId: string;
  status: string;
  s3Key: string;
  s3Bucket: string;
  outputS3Prefix?: string;
  retryCount?: number;
  maxRetries?: number;
  createdAt?: string;
  updatedAt?: string;
  startedAt?: string;
  finishedAt?: string;
  s3Download?: S3DownloadStage;
  ffmpegJob?: FfmpegJobStage;
  s3Upload?: S3UploadStage;
  cleanup?: CleanupStage;
  // Legacy flat fields (backward compat)
  error?: string;
  lastError?: string;
  errorMessage?: string;
  inputFile?: string;
  outputFile?: string;
  progress?: number;
  [key: string]: unknown;
}

export interface QueueStats {
  totalJobs: number;
  byStatus: Record<string, number>;
  stream?: { messages: number; bytes: number; firstSeq: number; lastSeq: number };
  dlq?: Record<string, { messages: number }>;
  consumer?: { pending: number; ackFloor: number };
  workers?: { configured: number; busy: number; idle: number };
  [key: string]: unknown;
}

export interface ListJobsResult {
  jobs: Job[];
  total: number;
  limit?: number;
  offset?: number;
}

/** Extract the most relevant error message from a Job */
export function getJobError(job: Job): string {
  // Check nested stage errors first
  const stageErrors: StageError[] = [
    ...(job.s3Download?.errors || []),
    ...(job.ffmpegJob?.errors || []),
    ...(job.s3Upload?.errors || []),
  ];
  if (stageErrors.length > 0) {
    return stageErrors.map(e => e.message).join("; ");
  }
  // Fallback to flat fields
  return job.lastError || job.error || job.errorMessage || "";
}

export const ffmpegQueue = {
  processVideo(baseUrl: string, params: { s3Key: string; s3Bucket: string; outputS3Prefix: string; maxRetries?: number }, apiKey?: string) {
    return rpc<{ jobId: string; status: string }>(baseUrl, "FfmpegQueue.ProcessVideoCallback", params, apiKey);
  },

  getJobStatus(baseUrl: string, jobId: string, apiKey?: string) {
    return rpc<Job>(baseUrl, "FfmpegQueue.GetJobStatus", { jobId }, apiKey);
  },

  listJobs(baseUrl: string, params: { status?: string; limit?: number; offset?: number; sortOrder?: string } = {}, apiKey?: string) {
    return rpc<ListJobsResult>(baseUrl, "FfmpegQueue.ListJobs", params, apiKey);
  },

  getQueueStats(baseUrl: string, apiKey?: string) {
    return rpc<QueueStats>(baseUrl, "FfmpegQueue.GetQueueStats", {}, apiKey);
  },

  cancelJob(baseUrl: string, jobId: string, apiKey?: string) {
    return rpc<{ jobId: string; cancelled: boolean }>(baseUrl, "FfmpegQueue.CancelJob", { jobId }, apiKey);
  },

  restartJob(baseUrl: string, jobId: string, apiKey?: string) {
    return rpc<{ jobId: string; restarted: boolean; status: string }>(baseUrl, "FfmpegQueue.RestartJob", { jobId }, apiKey);
  },

  deleteJob(baseUrl: string, jobId: string, apiKey?: string) {
    return rpc<{ jobId: string; deleted: boolean }>(baseUrl, "FfmpegQueue.DeleteJob", { jobId }, apiKey);
  },

  purgeCompleted(baseUrl: string, apiKey?: string) {
    return rpc<{ purged: number }>(baseUrl, "FfmpegQueue.PurgeCompleted", {}, apiKey);
  },

  purgeAll(baseUrl: string, apiKey?: string) {
    return rpc<{ purged: number }>(baseUrl, "FfmpegQueue.PurgeAll", {}, apiKey);
  },

  listFailedJobs(baseUrl: string, limit = 20, apiKey?: string) {
    return rpc<{ jobs: Job[]; total: number }>(baseUrl, "FfmpegQueue.ListFailedJobs", { limit }, apiKey);
  },

  dlq(baseUrl: string, limit = 20, apiKey?: string) {
    return rpc<{ jobs: Job[]; total: number }>(baseUrl, "FfmpegQueue.Dlq", { limit }, apiKey);
  },

  getMethodDoc(baseUrl: string, methodName?: string, apiKey?: string) {
    const params: Record<string, unknown> = methodName ? { getMethodByName: methodName } : {};
    return rpc<unknown>(baseUrl, "Doc", params, apiKey);
  },
};
