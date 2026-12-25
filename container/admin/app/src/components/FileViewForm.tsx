import { useState, useRef, useEffect } from "react";
import Hls from "hls.js";
import { Eye, Loader2, ExternalLink, Search, Copy, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

interface RpcResponse<T = unknown> {
  id: number;
  result?: T;
  error?: { code: number; message: string };
}

interface FileViewFormProps {
  baseUrl: string;
  token: string;
}

export default function FileViewForm({ baseUrl, token }: FileViewFormProps) {
  const [reportNumber, setReportNumber] = useState("");
  const [filename, setFilename] = useState("");
  const [loading, setLoading] = useState(false);
  const [viewUrl, setViewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const handleGetUrl = async () => {
    if (!baseUrl || !token || !reportNumber || !filename) return;

    setLoading(true);
    setError(null);
    setViewUrl(null);

    try {
      const res = await fetch(baseUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          id: 1,
          method: "ObjectStorage.GetTemporaryViewUrl",
          params: { reportNumber, filename },
        }),
      });

      if (!res.ok) throw new Error(`HTTP ${res.status}: ${res.statusText}`);

      const data: RpcResponse<Record<string, unknown>> = await res.json();
      if (data.error) throw new Error(data.error.message);

      const url =
        (data.result as any)?.url ??
        (data.result as any)?.Url ??
        (data.result as any)?.URL;

      if (!url) throw new Error(`Нет url в ответе: ${JSON.stringify(data.result)}`);

      setViewUrl(url);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async () => {
    if (!viewUrl) return;
    await navigator.clipboard.writeText(viewUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const canRequest = baseUrl && token && reportNumber && filename && !loading;

  const isHls = viewUrl && /\.m3u8(\?|$)/i.test(viewUrl);
  const isImage = viewUrl && /\.(jpg|jpeg|png|gif|webp|svg|bmp)(\?|$)/i.test(viewUrl);
  const isVideo = viewUrl && !isHls && /\.(mp4|webm|ogg|mov)(\?|$)/i.test(viewUrl);
  const isAudio = viewUrl && /\.(mp3|wav|aac|flac)(\?|$)/i.test(viewUrl);
  const isPdf = viewUrl && /\.pdf(\?|$)/i.test(viewUrl);

  const hlsVideoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);

  useEffect(() => {
    if (!isHls || !viewUrl) return;

    const video = hlsVideoRef.current;
    if (!video) return;

    if (Hls.isSupported()) {
      const hls = new Hls();
      hlsRef.current = hls;
      hls.loadSource(viewUrl);
      hls.attachMedia(video);
    } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
      video.src = viewUrl;
    }

    return () => {
      hlsRef.current?.destroy();
      hlsRef.current = null;
    };
  }, [viewUrl, isHls]);

  return (
    <div className="space-y-4">
      {/* Search form */}
      <div className="rounded-2xl border border-border bg-card shadow-sm shadow-black/[0.03] p-5 space-y-4">
        <div className="grid sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="viewReport" className="text-xs font-medium">
              Номер отчёта
            </Label>
            <Input
              id="viewReport"
              placeholder="RPT-2024-001"
              value={reportNumber}
              onChange={(e) => setReportNumber(e.target.value)}
              className="h-9 text-sm bg-background"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="viewFilename" className="text-xs font-medium">
              Имя файла
            </Label>
            <Input
              id="viewFilename"
              placeholder="video.mp4"
              value={filename}
              onChange={(e) => setFilename(e.target.value)}
              className="h-9 text-sm bg-background"
            />
          </div>
        </div>

        <Button
          onClick={handleGetUrl}
          disabled={!canRequest}
          className="w-full h-11 rounded-xl font-medium shadow-sm active:scale-[0.98] transition-transform"
        >
          {loading ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Получение ссылки…
            </>
          ) : (
            <>
              <Search className="mr-2 h-4 w-4" />
              Получить ссылку
            </>
          )}
        </Button>
      </div>

      {/* Error */}
      {error && (
        <div className="rounded-xl border border-destructive/20 bg-destructive/[0.04] p-4 animate-fade-in">
          <p className="text-sm text-destructive">{error}</p>
        </div>
      )}

      {/* Result */}
      {viewUrl && (
        <div className="space-y-4 animate-slide-up">
          {/* URL bar */}
          <div className="rounded-xl border border-border bg-card shadow-sm shadow-black/[0.03] p-3 flex items-center gap-2">
            <div className="flex-1 min-w-0 px-2">
              <p className="text-xs text-muted-foreground truncate font-mono">
                {viewUrl}
              </p>
            </div>
            <button
              onClick={handleCopy}
              className="shrink-0 h-8 w-8 rounded-lg flex items-center justify-center hover:bg-secondary transition-colors active:scale-95"
              title="Копировать ссылку"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-accent" />
              ) : (
                <Copy className="h-3.5 w-3.5 text-muted-foreground" />
              )}
            </button>
            <a
              href={viewUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0 h-8 w-8 rounded-lg flex items-center justify-center hover:bg-secondary transition-colors active:scale-95"
              title="Открыть в новой вкладке"
            >
              <ExternalLink className="h-3.5 w-3.5 text-muted-foreground" />
            </a>
          </div>

          {/* Media preview */}
          {(isImage || isVideo || isHls || isAudio || isPdf) && (
            <div className="rounded-2xl border border-border bg-card shadow-sm shadow-black/[0.03] overflow-hidden">
              {isImage && (
                <img
                  src={viewUrl}
                  alt={filename}
                  className="w-full max-h-[28rem] object-contain bg-secondary/30"
                />
              )}
               {isVideo && (
                 <video
                   src={viewUrl}
                   controls
                   className="w-full max-h-[28rem] bg-black"
                 />
               )}
               {isHls && (
                 <video
                   ref={hlsVideoRef}
                   controls
                   className="w-full max-h-[28rem] bg-black"
                 />
               )}
              {isAudio && (
                <div className="p-6">
                  <audio src={viewUrl} controls className="w-full" />
                </div>
              )}
              {isPdf && (
                <iframe
                  src={viewUrl}
                  className="w-full h-[28rem]"
                  title={filename}
                />
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
