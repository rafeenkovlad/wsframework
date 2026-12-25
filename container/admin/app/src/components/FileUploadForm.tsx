import { useState, useRef, useCallback } from "react";
import {
  Upload, X, FileIcon, CheckCircle2, AlertCircle, Loader2,
  CloudUpload, Trash2, RotateCcw
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { uploadFileChunked, CHUNK_SIZE, type UploadProgress } from "@/lib/s3-upload";
import { cn } from "@/lib/utils";

interface FileUploadFormProps {
  baseUrl: string;
  token: string;
}

interface FileEntry {
  file: File;
  id: string;
  status: "pending" | "uploading" | "done" | "error";
  progress: number;
  error?: string;
  resultPath?: string;
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 Б";
  const k = 1024;
  const sizes = ["Б", "КБ", "МБ", "ГБ"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
}

function getFileIcon(name: string) {
  const ext = name.split(".").pop()?.toLowerCase() || "";
  if (["mp4", "webm", "mov", "avi", "mkv"].includes(ext)) return "🎬";
  if (["mp3", "wav", "aac", "flac", "ogg"].includes(ext)) return "🎵";
  if (["jpg", "jpeg", "png", "gif", "webp", "svg", "bmp"].includes(ext)) return "🖼";
  if (["pdf"].includes(ext)) return "📄";
  if (["zip", "rar", "7z", "tar", "gz"].includes(ext)) return "📦";
  return "📎";
}

export default function FileUploadForm({ baseUrl, token }: FileUploadFormProps) {
  const [reportNumber, setReportNumber] = useState("");
  const [files, setFiles] = useState<FileEntry[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const addFiles = useCallback((newFiles: FileList | File[]) => {
    const entries: FileEntry[] = Array.from(newFiles).map((file) => ({
      file,
      id: crypto.randomUUID(),
      status: "pending" as const,
      progress: 0,
    }));
    setFiles((prev) => [...prev, ...entries]);
  }, []);

  const removeFile = useCallback((id: string) => {
    setFiles((prev) => prev.filter((f) => f.id !== id));
  }, []);

  const clearDone = useCallback(() => {
    setFiles((prev) => prev.filter((f) => f.status !== "done"));
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files);
    },
    [addFiles]
  );

  const handleUploadAll = async () => {
    if (!baseUrl || !token || !reportNumber) return;

    const pending = files.filter((f) => f.status === "pending" || f.status === "error");
    if (!pending.length) return;

    setIsUploading(true);
    abortRef.current = new AbortController();

    for (const entry of pending) {
      if (abortRef.current.signal.aborted) break;

      setFiles((prev) =>
        prev.map((f) =>
          f.id === entry.id ? { ...f, status: "uploading", progress: 0, error: undefined } : f
        )
      );

      try {
        const onProgress = (p: UploadProgress) => {
          setFiles((prev) =>
            prev.map((f) => (f.id === entry.id ? { ...f, progress: p.percent } : f))
          );
        };

        const resultPath = await uploadFileChunked(
          entry.file, baseUrl, token, reportNumber, onProgress, abortRef.current.signal
        );

        setFiles((prev) =>
          prev.map((f) =>
            f.id === entry.id ? { ...f, status: "done", progress: 100, resultPath } : f
          )
        );
      } catch (err) {
        if ((err as Error).name === "AbortError") break;
        setFiles((prev) =>
          prev.map((f) =>
            f.id === entry.id ? { ...f, status: "error", error: (err as Error).message } : f
          )
        );
      }
    }

    setIsUploading(false);
  };

  const handleAbort = () => {
    abortRef.current?.abort();
  };

  const pendingCount = files.filter((f) => f.status === "pending" || f.status === "error").length;
  const doneCount = files.filter((f) => f.status === "done").length;
  const canUpload = baseUrl && token && reportNumber && pendingCount > 0 && !isUploading;

  return (
    <div className="space-y-4">
      {/* Report number input */}
      <div className="rounded-2xl border border-border bg-card shadow-sm shadow-black/[0.03] p-5">
        <div className="space-y-1.5">
          <Label htmlFor="report" className="text-xs font-medium">
            Номер отчёта
          </Label>
          <Input
            id="report"
            placeholder="RPT-2024-001"
            value={reportNumber}
            onChange={(e) => setReportNumber(e.target.value)}
            className="h-9 text-sm bg-background"
          />
        </div>
      </div>

      {/* Drop zone */}
      <div
        className={cn(
          "group relative rounded-2xl border-2 border-dashed transition-all duration-300 cursor-pointer overflow-hidden",
          isDragging
            ? "border-primary bg-primary/[0.04] scale-[1.01]"
            : "border-border hover:border-primary/30 hover:bg-card/50"
        )}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
      >
        <div className="flex flex-col items-center justify-center gap-3 py-12 px-6">
          <div
            className={cn(
              "h-12 w-12 rounded-2xl flex items-center justify-center transition-all duration-300",
              isDragging
                ? "bg-primary/10 scale-110"
                : "bg-secondary group-hover:bg-primary/10"
            )}
          >
            <CloudUpload
              className={cn(
                "h-5 w-5 transition-colors duration-300",
                isDragging ? "text-primary" : "text-muted-foreground group-hover:text-primary"
              )}
            />
          </div>
          <div className="text-center">
            <p className="text-sm font-medium text-foreground">
              Перетащите файлы сюда
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              или{" "}
              <span className="text-primary font-medium underline underline-offset-2">
                выберите с диска
              </span>
              {" · "}файлы &gt;5 МБ загружаются чанками
            </p>
          </div>
        </div>
        <input
          ref={fileInputRef}
          type="file"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) addFiles(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      {/* File list */}
      {files.length > 0 && (
        <div className="space-y-2 animate-fade-in">
          {/* Summary bar */}
          <div className="flex items-center justify-between px-1">
            <p className="text-xs text-muted-foreground">
              {files.length} файл{files.length > 1 ? (files.length < 5 ? "а" : "ов") : ""}
              {doneCount > 0 && (
                <span className="text-accent"> · {doneCount} загружено</span>
              )}
            </p>
            {doneCount > 0 && !isUploading && (
              <button
                onClick={clearDone}
                className="text-xs text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1"
              >
                <Trash2 className="h-3 w-3" />
                Очистить
              </button>
            )}
          </div>

          {files.map((entry, i) => (
            <div
              key={entry.id}
              className="animate-slide-up rounded-xl border border-border bg-card shadow-sm shadow-black/[0.02] p-3 flex items-center gap-3 transition-all duration-200 hover:shadow-md hover:shadow-black/[0.04]"
              style={{ animationDelay: `${i * 40}ms` }}
            >
              {/* File type emoji */}
              <div className="h-9 w-9 rounded-lg bg-secondary flex items-center justify-center text-base shrink-0">
                {entry.status === "done" ? (
                  <CheckCircle2 className="h-4.5 w-4.5 text-accent" />
                ) : entry.status === "error" ? (
                  <AlertCircle className="h-4.5 w-4.5 text-destructive" />
                ) : entry.status === "uploading" ? (
                  <Loader2 className="h-4.5 w-4.5 text-primary animate-spin" />
                ) : (
                  <span>{getFileIcon(entry.file.name)}</span>
                )}
              </div>

              {/* Info */}
              <div className="flex-1 min-w-0 space-y-1.5">
                <div className="flex items-baseline gap-2">
                  <span className="text-sm font-medium truncate text-card-foreground">
                    {entry.file.name}
                  </span>
                  <span className="text-[11px] text-muted-foreground shrink-0 tabular-nums">
                    {formatBytes(entry.file.size)}
                  </span>
                </div>

                {entry.status === "uploading" && (
                  <div className="flex items-center gap-2">
                    <Progress value={entry.progress} className="h-1 flex-1" />
                    <span className="text-[11px] text-muted-foreground tabular-nums w-8 text-right">
                      {entry.progress}%
                    </span>
                  </div>
                )}
                {entry.status === "error" && (
                  <p className="text-xs text-destructive leading-snug">{entry.error}</p>
                )}
                {entry.status === "done" && entry.resultPath && (
                  <p className="text-[11px] text-muted-foreground truncate font-mono">
                    {entry.resultPath}
                  </p>
                )}
              </div>

              {/* Actions */}
              {(entry.status === "pending" || entry.status === "error") && (
                <button
                  onClick={(e) => { e.stopPropagation(); removeFile(entry.id); }}
                  className="shrink-0 h-7 w-7 rounded-lg flex items-center justify-center hover:bg-destructive/10 transition-colors active:scale-95"
                >
                  <X className="h-3.5 w-3.5 text-muted-foreground hover:text-destructive" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Actions */}
      <div className="flex gap-2.5 pt-1">
        <Button
          onClick={handleUploadAll}
          disabled={!canUpload}
          className="flex-1 h-11 rounded-xl font-medium shadow-sm active:scale-[0.98] transition-transform"
        >
          {isUploading ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Загрузка…
            </>
          ) : (
            <>
              <Upload className="mr-2 h-4 w-4" />
              Загрузить{pendingCount > 0 ? ` (${pendingCount})` : ""}
            </>
          )}
        </Button>
        {isUploading && (
          <Button
            variant="outline"
            onClick={handleAbort}
            className="h-11 rounded-xl px-5 active:scale-[0.98] transition-transform"
          >
            Отмена
          </Button>
        )}
      </div>
    </div>
  );
}
