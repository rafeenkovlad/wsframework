const CHUNK_SIZE = 5 * 1024 * 1024; // 5MB minimum for S3 multipart

interface RpcResponse<T = unknown> {
  id: number;
  result?: T;
  error?: { code: number; message: string };
}

interface InitiateResult {
  uploadId: string;
  path: string;
}

interface PartUrlsResult {
  urls: string[];
}

interface UploadProgress {
  loaded: number;
  total: number;
  percent: number;
  partNumber: number;
  totalParts: number;
}

async function rpcCall<T>(
  baseUrl: string,
  token: string,
  method: string,
  params: Record<string, unknown>
): Promise<T> {
  const res = await fetch(baseUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ id: 1, method, params }),
  });

  if (!res.ok) {
    throw new Error(`HTTP ${res.status}: ${res.statusText}`);
  }

  const data: RpcResponse<T> = await res.json();
  if (data.error) {
    throw new Error(`RPC Error: ${data.error.message}`);
  }
  return data.result as T;
}

export async function uploadFileChunked(
  file: File,
  baseUrl: string,
  token: string,
  reportNumber: string,
  onProgress?: (progress: UploadProgress) => void,
  abortSignal?: AbortSignal
): Promise<string> {
  const totalParts = Math.ceil(file.size / CHUNK_SIZE);

  // 1. Initiate multipart upload
  const initRaw = await rpcCall<Record<string, unknown>>(
    baseUrl,
    token,
    "ObjectStorage.InitiateMultipartUpload",
    { reportNumber, filename: file.name }
  );

  console.log("InitiateMultipartUpload response:", JSON.stringify(initRaw, null, 2));

  const uploadId = (initRaw as any).uploadId ?? (initRaw as any).UploadId ?? (initRaw as any).upload_id;
  const path = (initRaw as any).path ?? (initRaw as any).Path ?? (initRaw as any).key ?? (initRaw as any).Key;
  const resolvedPath = path ?? `${reportNumber}/${file.name}`;

  if (!uploadId) {
    throw new Error(`Missing uploadId in InitiateMultipartUpload response: ${JSON.stringify(initRaw)}`);
  }

  try {
    // 2. Get presigned URLs for all parts
    const urlsResult = await rpcCall<Record<string, unknown>>(
      baseUrl,
      token,
      "ObjectStorage.GetPartUploadUrls",
      { reportNumber, filename: file.name, uploadId, partCount: totalParts }
    );

    console.log("GetPartUploadUrls response:", JSON.stringify(urlsResult, null, 2));

    // Response shape: { urls: [{ partNumber: 1, url: "..." }, ...], key: "..." }
    const rawUrls = (urlsResult as any).urls;
    if (!Array.isArray(rawUrls) || rawUrls.length === 0) {
      throw new Error(`Unexpected GetPartUploadUrls response: ${JSON.stringify(urlsResult)}`);
    }

    // Sort by partNumber and extract url strings
    const sortedParts = [...rawUrls].sort((a: any, b: any) => a.partNumber - b.partNumber);
    const urls: string[] = sortedParts.map((p: any) => p.url);

    // 3. Upload each chunk
    for (let i = 0; i < totalParts; i++) {
      if (abortSignal?.aborted) {
        throw new DOMException("Upload aborted", "AbortError");
      }

      const start = i * CHUNK_SIZE;
      const end = Math.min(start + CHUNK_SIZE, file.size);
      const chunk = file.slice(start, end);

      const uploadRes = await fetch(urls[i], {
        method: "PUT",
        body: chunk,
        signal: abortSignal,
      });

      if (!uploadRes.ok) {
        throw new Error(`Failed to upload part ${i + 1}: ${uploadRes.statusText}`);
      }

      onProgress?.({
        loaded: end,
        total: file.size,
        percent: Math.round((end / file.size) * 100),
        partNumber: i + 1,
        totalParts,
      });
    }

    // 4. Fetch ETags via ListParts (avoids CORS ExposeHeaders requirement)
    const listResult = await rpcCall<{ parts: { partNumber: number; etag: string; size: number }[] }>(
      baseUrl,
      token,
      "ObjectStorage.ListParts",
      { reportNumber, filename: file.name, uploadId }
    );

    console.log("ListParts response:", JSON.stringify(listResult, null, 2));

    const parts = listResult.parts
      .sort((a, b) => a.partNumber - b.partNumber)
      .map(({ partNumber, etag }) => ({ partNumber, etag }));

    // 4. Complete multipart upload
    await rpcCall(baseUrl, token, "ObjectStorage.CompleteMultipartUpload", {
      reportNumber,
      filename: file.name,
      uploadId,
      parts,
    });

    return resolvedPath;
  } catch (err) {
    // Abort on failure
    try {
      await rpcCall(baseUrl, token, "ObjectStorage.AbortMultipartUpload", {
        reportNumber,
        filename: file.name,
        uploadId,
      });
    } catch {
      // ignore abort errors
    }
    throw err;
  }
}

export async function uploadFileSimple(
  file: File,
  baseUrl: string,
  token: string,
  path: string
): Promise<string> {
  const result = await rpcCall<{ url: string }>(
    baseUrl,
    token,
    "ObjectStorage.GetTemporaryUploadUrl",
    { path }
  );

  await fetch(result.url, {
    method: "PUT",
    body: file,
    headers: { "Content-Type": file.type },
  });

  return path;
}

export { CHUNK_SIZE };
export type { UploadProgress };
