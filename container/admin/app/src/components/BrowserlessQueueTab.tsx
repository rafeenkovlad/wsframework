import { useState, useEffect, useCallback } from "react";
import {
  RefreshCw, Square, RotateCcw, Trash2,
  Globe, Clock, CheckCircle2, XCircle, AlertTriangle, Server,
  Loader2, Eraser, Send, FileText, Search, Copy, Check
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import { browserlessQueue, getBrowserlessJobError, type BrowserlessJob, type BrowserlessQueueStats } from "@/lib/browserless-queue";
import { ErrorDetailTrigger } from "@/components/ErrorDetailDialog";
import PipelineDiagram from "@/components/PipelineDiagram";

/* ── Status config ── */
const STATUS_CONFIG: Record<string, { label: string; icon: React.ElementType; className: string }> = {
  browserless_pending:              { label: "В очереди",       icon: Clock,        className: "bg-secondary text-secondary-foreground" },
  browserless_processing:           { label: "Обработка",       icon: Loader2,      className: "bg-primary/12 text-primary" },
  browserless_completed:            { label: "Готово",          icon: CheckCircle2,  className: "bg-accent/12 text-accent" },
  browserless_failed:               { label: "Ошибка",         icon: XCircle,       className: "bg-destructive/12 text-destructive" },
  browserless_cancelled:            { label: "Отменено",        icon: AlertTriangle, className: "bg-muted text-muted-foreground" },
  browserless_s3_upload_pending:    { label: "Ожид. загрузки",  icon: Clock,         className: "bg-secondary text-secondary-foreground" },
  browserless_s3_uploading:         { label: "Загрузка S3",     icon: Loader2,       className: "bg-primary/12 text-primary" },
  browserless_s3_upload_failed:     { label: "Ошибка загр.",    icon: XCircle,       className: "bg-destructive/12 text-destructive" },
  browserless_processing_restarted: { label: "Перезап. обр.",   icon: RotateCcw,     className: "bg-secondary text-secondary-foreground" },
  browserless_s3_upload_restarted:  { label: "Перезап. загр.",  icon: RotateCcw,     className: "bg-secondary text-secondary-foreground" },
};

function StatusBadge({ status }: { status: string }) {
  const cfg = STATUS_CONFIG[status] || STATUS_CONFIG.browserless_pending;
  const Icon = cfg.icon;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium ${cfg.className}`}>
      <Icon className={`h-3 w-3 ${["browserless_processing", "browserless_s3_uploading"].includes(status) ? "animate-spin" : ""}`} />
      {cfg.label}
    </span>
  );
}

function StatCard({ label, value, icon: Icon, accent }: { label: string; value: number; icon: React.ElementType; accent?: string }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4 flex items-center gap-3 shadow-sm shadow-black/[0.02]">
      <div className={`h-9 w-9 rounded-lg flex items-center justify-center shrink-0 ${accent || "bg-secondary"}`}>
        <Icon className="h-4 w-4" />
      </div>
      <div>
        <p className="text-2xl font-semibold tabular-nums leading-none text-card-foreground">{value}</p>
        <p className="text-xs text-muted-foreground mt-0.5">{label}</p>
      </div>
    </div>
  );
}

function ClickableJobId({ value, onClick }: { value: string; onClick: (id: string) => void }) {
  if (!value) return <span className="text-muted-foreground">—</span>;
  return (
    <button onClick={() => onClick(value)} className="inline-flex items-center gap-1 text-left cursor-pointer hover:text-primary transition-colors" title={value}>
      <Search className="h-3 w-3 opacity-40 shrink-0" />
      <span className="truncate max-w-[90px]">{value.slice(0, 8)}…</span>
    </button>
  );
}

export default function BrowserlessQueueTab({ queueUrl, apiKey }: { queueUrl: string; apiKey?: string }) {
  const [jobs, setJobs] = useState<BrowserlessJob[]>([]);
  const [stats, setStats] = useState<BrowserlessQueueStats | null>(null);
  const [filterStatus, setFilterStatus] = useState("all");
  const [sortField, setSortField] = useState<"createdAt" | "updatedAt">("createdAt");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [loading, setLoading] = useState(false);
  const [polling, setPolling] = useState(false);

  // New job form
  const [showNewJob, setShowNewJob] = useState(false);
  const [newUrl, setNewUrl] = useState("");
  const [newOutputPrefix, setNewOutputPrefix] = useState("");
  const [newS3Bucket, setNewS3Bucket] = useState("");
  const [newFormat, setNewFormat] = useState("png");
  const [newViewportWidth, setNewViewportWidth] = useState(1920);
  const [newViewportHeight, setNewViewportHeight] = useState(1080);
  const [newMaxRetries, setNewMaxRetries] = useState(3);
  const [submitting, setSubmitting] = useState(false);

  // Doc
  const [docMethod, setDocMethod] = useState("BrowserlessQueue.ProcessBrowserlessCallback");
  const [docResult, setDocResult] = useState<unknown>(null);
  const [docLoading, setDocLoading] = useState(false);

  // Job Lookup
  const [showJobLookup, setShowJobLookup] = useState(false);
  const [lookupJobId, setLookupJobId] = useState("");
  const [lookupResult, setLookupResult] = useState<Record<string, unknown> | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState("");
  const [copiedField, setCopiedField] = useState<string | null>(null);

  async function handleJobLookup() {
    if (!lookupJobId.trim()) return;
    setLookupLoading(true);
    setLookupError("");
    setLookupResult(null);
    try {
      const res = await browserlessQueue.getJobStatus(queueUrl, lookupJobId.trim(), apiKey);
      setLookupResult(res as unknown as Record<string, unknown>);
    } catch (e: any) {
      setLookupError(e.message);
    } finally {
      setLookupLoading(false);
    }
  }

  function openJobLookup(jobId: string) {
    setLookupJobId(jobId);
    setLookupResult(null);
    setLookupError("");
    setShowJobLookup(true);
    (async () => {
      setLookupLoading(true);
      try {
        const res = await browserlessQueue.getJobStatus(queueUrl, jobId, apiKey);
        setLookupResult(res as unknown as Record<string, unknown>);
      } catch (e: any) {
        setLookupError(e.message);
      } finally {
        setLookupLoading(false);
      }
    })();
  }

  function copyFieldValue(key: string, value: string) {
    navigator.clipboard.writeText(value);
    setCopiedField(key);
    setTimeout(() => setCopiedField(null), 2000);
  }

  const connected = Boolean(queueUrl);

  const refresh = useCallback(async () => {
    if (!queueUrl) return;
    setLoading(true);
    try {
      const [statsRes, jobsRes] = await Promise.all([
        browserlessQueue.getQueueStats(queueUrl, apiKey),
        browserlessQueue.listJobs(queueUrl, {
          status: filterStatus === "all" ? undefined : filterStatus,
          limit: 50,
          sortOrder,
        }, apiKey),
      ]);
      setStats(statsRes);
      setJobs(jobsRes.jobs || []);
    } catch (e: any) {
      toast.error("Ошибка загрузки", { description: e.message });
    } finally {
      setLoading(false);
    }
  }, [queueUrl, filterStatus, sortOrder]);


  useEffect(() => {
    if (connected) refresh();
  }, [connected, refresh]);

  useEffect(() => {
    if (!polling || !connected) return;
    const id = setInterval(refresh, 4000);
    return () => clearInterval(id);
  }, [polling, connected, refresh]);

  async function handleAction(action: "cancel" | "restart" | "delete", jobId: string) {
    try {
      if (action === "cancel") await browserlessQueue.cancelJob(queueUrl, jobId, apiKey);
      else if (action === "restart") await browserlessQueue.restartJob(queueUrl, jobId, apiKey);
      else await browserlessQueue.deleteJob(queueUrl, jobId, apiKey);
      toast.success(action === "cancel" ? "Задача отменена" : action === "restart" ? "Задача перезапущена" : "Задача удалена");
      refresh();
    } catch (e: any) {
      toast.error("Ошибка", { description: e.message });
    }
  }

  async function handlePurge() {
    try {
      const res = await browserlessQueue.purgeCompleted(queueUrl, apiKey);
      toast.success("Завершённые задачи очищены", { description: `Удалено: ${res.purged}` });
      refresh();
    } catch (e: any) {
      toast.error("Ошибка", { description: e.message });
    }
  }

  async function handlePurgeAll() {
    try {
      const res = await browserlessQueue.purgeAll(queueUrl, apiKey);
      toast.success("Все задачи очищены", { description: `Удалено: ${res.purged}` });
      refresh();
    } catch (e: any) {
      toast.error("Ошибка", { description: e.message });
    }
  }

  async function handleSubmitJob() {
    if (!newUrl.trim() || !newOutputPrefix.trim()) return;
    setSubmitting(true);
    try {
      const res = await browserlessQueue.processBrowserless(queueUrl, {
        url: newUrl,
        outputS3Prefix: newOutputPrefix,
        s3Bucket: newS3Bucket || undefined,
        format: newFormat || undefined,
        viewportWidth: newViewportWidth,
        viewportHeight: newViewportHeight,
        maxRetries: newMaxRetries,
      }, apiKey);
      toast.success("Задача создана", { description: `Job ID: ${res.jobId}` });
      setShowNewJob(false);
      setNewUrl("");
      setNewOutputPrefix("");
      refresh();
    } catch (e: any) {
      toast.error("Ошибка создания", { description: e.message });
    } finally {
      setSubmitting(false);
    }
  }

  async function loadDoc() {
    if (!docMethod.trim()) return;
    setDocLoading(true);
    try {
      const res = await browserlessQueue.getMethodDoc(queueUrl, docMethod, apiKey);
      setDocResult(res);
    } catch (e: any) {
      toast.error("Ошибка", { description: e.message });
    } finally {
      setDocLoading(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Header bar */}
      <div className="flex items-center gap-3">
        <div className="h-9 w-9 rounded-xl bg-primary/10 flex items-center justify-center">
          <Globe className="h-4.5 w-4.5 text-primary" />
        </div>
        <div>
          <h2 className="text-base font-semibold text-foreground leading-tight">Browserless Queue</h2>
          <p className="text-xs text-muted-foreground">Скриншоты и PDF страниц</p>
        </div>
        {connected && (
          <div className="ml-auto flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={() => setPolling(!polling)} className={`text-xs gap-1.5 ${polling ? "text-accent" : ""}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${polling ? "bg-accent animate-pulse" : "bg-muted-foreground/40"}`} />
              {polling ? "Live" : "Auto"}
            </Button>
            <Button variant="outline" size="sm" onClick={refresh} disabled={loading} className="gap-1.5">
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              Обновить
            </Button>
          </div>
        )}
      </div>


      {connected && (
        <>
          {/* Stats */}
          {stats && (() => {
            const by = stats.byStatus || {};
            const processing = (by.browserless_pending ?? 0) + (by.browserless_processing ?? 0);
            const uploading = (by.browserless_s3_upload_pending ?? 0) + (by.browserless_s3_uploading ?? 0);
            const errors = (by.browserless_failed ?? 0) + (by.browserless_s3_upload_failed ?? 0);
            const done = by.browserless_completed ?? 0;
            const cancelled = by.browserless_cancelled ?? 0;
            return (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                <StatCard label="Обработка" value={processing} icon={Loader2} accent="bg-primary/10" />
                <StatCard label="Загрузка S3" value={uploading} icon={Send} accent="bg-primary/10" />
                <StatCard label="Готово" value={done} icon={CheckCircle2} accent="bg-accent/10" />
                <StatCard label="Ошибки" value={errors} icon={XCircle} accent="bg-destructive/10" />
                <StatCard label="Отменено" value={cancelled} icon={AlertTriangle} accent="bg-muted" />
              </div>
            );
          })()}

          <PipelineDiagram byStatus={stats?.byStatus} variant="browserless" />

          {/* Tabs: Jobs / Doc */}
          <Tabs defaultValue="jobs" className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <TabsList>
                <TabsTrigger value="jobs" className="gap-1.5 text-xs">
                  <Globe className="h-3.5 w-3.5" /> Задачи
                </TabsTrigger>
                <TabsTrigger value="doc" className="gap-1.5 text-xs">
                  <FileText className="h-3.5 w-3.5" /> Документация
                </TabsTrigger>
              </TabsList>
            </div>

            <TabsContent value="jobs" className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <Select value={filterStatus} onValueChange={(v) => setFilterStatus(v)}>
                  <SelectTrigger className="w-40 h-9 text-sm">
                    <SelectValue placeholder="Все статусы" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Все статусы</SelectItem>
                    <SelectItem value="browserless_pending">В очереди</SelectItem>
                    <SelectItem value="browserless_processing">Обработка</SelectItem>
                    <SelectItem value="browserless_completed">Готово</SelectItem>
                    <SelectItem value="browserless_failed">Ошибка</SelectItem>
                    <SelectItem value="browserless_cancelled">Отменено</SelectItem>
                    <SelectItem value="browserless_s3_upload_pending">Ожид. загрузки</SelectItem>
                    <SelectItem value="browserless_s3_uploading">Загрузка S3</SelectItem>
                    <SelectItem value="browserless_s3_upload_failed">Ошибка загр.</SelectItem>
                    <SelectItem value="browserless_processing_restarted">Перезап. обр.</SelectItem>
                    <SelectItem value="browserless_s3_upload_restarted">Перезап. загр.</SelectItem>
                  </SelectContent>
                </Select>
                <div className="flex-1" />
                <Button variant="outline" size="sm" onClick={() => { setShowJobLookup(true); setLookupResult(null); setLookupError(""); setLookupJobId(""); }} className="gap-1.5 text-xs">
                  <Search className="h-3.5 w-3.5" />
                  Найти по ID
                </Button>
                <Button variant="outline" size="sm" onClick={handlePurge} className="gap-1.5 text-xs">
                  <Eraser className="h-3.5 w-3.5" />
                  Очистить готовые
                </Button>
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button variant="destructive" size="sm" className="gap-1.5 text-xs">
                      <Trash2 className="h-3.5 w-3.5" />
                      Очистить всё
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Удалить все задачи?</AlertDialogTitle>
                      <AlertDialogDescription>
                        Это действие удалит все задачи из очереди Browserless и очистит временные файлы. Отменить невозможно.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Отмена</AlertDialogCancel>
                      <AlertDialogAction onClick={handlePurgeAll}>Удалить всё</AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
                <Button size="sm" onClick={() => setShowNewJob(true)} className="gap-1.5 text-xs">
                  <Send className="h-3.5 w-3.5" />
                  Новая задача
                </Button>
              </div>

              <div className="rounded-xl border border-border bg-card shadow-sm shadow-black/[0.03] overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="text-xs">Job ID</TableHead>
                      <TableHead className="text-xs">URL</TableHead>
                      <TableHead className="text-xs">Статус</TableHead>
                      <TableHead className="text-xs">Ошибка</TableHead>
                      <TableHead className="text-xs w-[150px]">
                        <button
                          onClick={() => { if (sortField === "createdAt") setSortOrder(p => p === "desc" ? "asc" : "desc"); else { setSortField("createdAt"); setSortOrder("desc"); } }}
                          className={`inline-flex items-center gap-1 hover:text-foreground transition-colors ${sortField === "createdAt" ? "text-foreground" : ""}`}
                        >
                          Создано {sortField === "createdAt" ? (sortOrder === "desc" ? "↓" : "↑") : ""}
                        </button>
                      </TableHead>
                      <TableHead className="text-xs w-[150px]">
                        <button
                          onClick={() => { if (sortField === "updatedAt") setSortOrder(p => p === "desc" ? "asc" : "desc"); else { setSortField("updatedAt"); setSortOrder("desc"); } }}
                          className={`inline-flex items-center gap-1 hover:text-foreground transition-colors ${sortField === "updatedAt" ? "text-foreground" : ""}`}
                        >
                          Обновлено {sortField === "updatedAt" ? (sortOrder === "desc" ? "↓" : "↑") : ""}
                        </button>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(() => {
                      const sorted = [...jobs].sort((a, b) => {
                        const aVal = new Date(a[sortField] || 0).getTime();
                        const bVal = new Date(b[sortField] || 0).getTime();
                        return sortOrder === "desc" ? bVal - aVal : aVal - bVal;
                      });
                      if (sorted.length === 0) return (
                        <TableRow>
                          <TableCell colSpan={7} className="text-center text-sm text-muted-foreground py-12">
                            {loading ? "Загрузка…" : "Нет задач"}
                          </TableCell>
                        </TableRow>
                      );
                      return sorted.map((job) => (
                        <TableRow key={job.jobId}>
                          <TableCell className="font-mono text-xs max-w-[140px]">
                            <ClickableJobId value={job.jobId} onClick={openJobLookup} />
                          </TableCell>
                          <TableCell className="text-xs max-w-[200px] truncate" title={job.browserlessJob?.url || "—"}>
                            {job.browserlessJob?.url || "—"}
                          </TableCell>
                          <TableCell>
                            <StatusBadge status={job.status} />
                          </TableCell>
                          <TableCell>
                            <ErrorDetailTrigger error={getBrowserlessJobError(job)} jobId={job.jobId} />
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {job.createdAt ? new Date(job.createdAt).toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "—"}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {job.updatedAt ? new Date(job.updatedAt).toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "—"}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-1">
                              {["browserless_pending", "browserless_processing", "browserless_s3_upload_pending", "browserless_s3_uploading", "browserless_processing_restarted", "browserless_s3_upload_restarted"].includes(job.status) && (
                                <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => handleAction("cancel", job.jobId)} title="Отменить">
                                  <Square className="h-3.5 w-3.5" />
                                </Button>
                              )}
                              {["browserless_failed", "browserless_cancelled", "browserless_s3_upload_failed", "browserless_processing", "browserless_s3_uploading"].includes(job.status) && (
                                <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => handleAction("restart", job.jobId)} title="Перезапустить">
                                  <RotateCcw className="h-3.5 w-3.5" />
                                </Button>
                              )}
                              {["browserless_completed", "browserless_failed", "browserless_cancelled", "browserless_s3_upload_failed"].includes(job.status) && (
                                <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive/70 hover:text-destructive" onClick={() => handleAction("delete", job.jobId)} title="Удалить">
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      ));
                    })()}
                  </TableBody>
                </Table>
              </div>
            </TabsContent>

            <TabsContent value="doc" className="space-y-4">
              <div className="flex flex-wrap items-end gap-2">
                <div className="space-y-1.5">
                  <Label className="text-xs">Имя метода</Label>
                  <Select value={docMethod} onValueChange={setDocMethod}>
                    <SelectTrigger className="w-80 h-9 text-sm">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {[
                        "BrowserlessQueue.ProcessBrowserlessCallback",
                        "BrowserlessQueue.GetJobStatus",
                        "BrowserlessQueue.ListJobs",
                        "BrowserlessQueue.ListFailedJobs",
                        "BrowserlessQueue.GetQueueStats",
                        "BrowserlessQueue.CancelJob",
                        "BrowserlessQueue.RestartJob",
                        "BrowserlessQueue.DeleteJob",
                        "BrowserlessQueue.PurgeCompleted",
                        "BrowserlessQueue.PurgeAll",
                      ].map((m) => (
                        <SelectItem key={m} value={m}>{m}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <Button size="sm" onClick={loadDoc} disabled={docLoading} className="gap-1.5 text-xs">
                  {docLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileText className="h-3.5 w-3.5" />}
                  Получить
                </Button>
              </div>

              {docResult && (
                <div className="rounded-xl border border-border bg-card shadow-sm shadow-black/[0.03] p-4">
                  <pre className="text-xs font-mono bg-muted/50 rounded-lg p-3 overflow-x-auto whitespace-pre-wrap break-all text-foreground">
                    {JSON.stringify(docResult, null, 2)}
                  </pre>
                </div>
              )}
            </TabsContent>
          </Tabs>
        </>
      )}

      {/* New job dialog */}
      <Dialog open={showNewJob} onOpenChange={setShowNewJob}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Новая задача Browserless</DialogTitle>
            <DialogDescription>Укажите параметры для захвата страницы</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs">URL страницы</Label>
              <Input placeholder="https://example.com/page" value={newUrl} onChange={(e) => setNewUrl(e.target.value)} className="h-9 text-sm" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Output S3 Prefix</Label>
              <Input placeholder="output/screenshots/" value={newOutputPrefix} onChange={(e) => setNewOutputPrefix(e.target.value)} className="h-9 text-sm" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">S3 Bucket (необязательно)</Label>
              <Input placeholder="По умолчанию из ENV" value={newS3Bucket} onChange={(e) => setNewS3Bucket(e.target.value)} className="h-9 text-sm" />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Формат</Label>
                <Select value={newFormat} onValueChange={setNewFormat}>
                  <SelectTrigger className="h-9 text-sm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="png">PNG</SelectItem>
                    <SelectItem value="pdf">PDF</SelectItem>
                    <SelectItem value="jpeg">JPEG</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Ширина</Label>
                <Input type="number" value={newViewportWidth} onChange={(e) => setNewViewportWidth(Number(e.target.value))} className="h-9 text-sm" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Высота</Label>
                <Input type="number" value={newViewportHeight} onChange={(e) => setNewViewportHeight(Number(e.target.value))} className="h-9 text-sm" />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Max Retries</Label>
              <Input type="number" min={0} max={10} value={newMaxRetries} onChange={(e) => setNewMaxRetries(Number(e.target.value))} className="h-9 text-sm w-24" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowNewJob(false)}>Отмена</Button>
            <Button onClick={handleSubmitJob} disabled={submitting || !newUrl.trim() || !newOutputPrefix.trim()} className="gap-1.5">
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Отправить
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Job Lookup Dialog */}
      <Dialog open={showJobLookup} onOpenChange={setShowJobLookup}>
        <DialogContent className="max-w-lg max-h-[85vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Search className="h-4 w-4" />
              Поиск задачи по ID
            </DialogTitle>
            <DialogDescription>Введите Job ID для получения полной информации</DialogDescription>
          </DialogHeader>
          <div className="flex gap-2">
            <Input placeholder="Job ID..." value={lookupJobId} onChange={(e) => setLookupJobId(e.target.value)} onKeyDown={(e) => e.key === "Enter" && handleJobLookup()} className="h-9 text-sm font-mono flex-1" />
            <Button size="sm" onClick={handleJobLookup} disabled={lookupLoading || !lookupJobId.trim()} className="gap-1.5 shrink-0">
              {lookupLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
              Найти
            </Button>
          </div>

          {lookupError && (
            <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3">
              <p className="text-sm text-destructive font-medium">Ошибка</p>
              <p className="text-xs text-destructive/80 mt-1 font-mono break-all">{lookupError}</p>
            </div>
          )}

          {lookupResult && (
            <div className="overflow-auto flex-1 -mx-1 px-1">
              <div className="space-y-0.5">
                {Object.entries(lookupResult).map(([key, value]) => {
                  if (value === undefined) return null;
                  const isNestedObject = value !== null && typeof value === "object" && !Array.isArray(value);
                  const isError = ["error", "lastError", "errorMessage"].includes(key) && value;
                  const isStatus = key === "status";

                  if (isNestedObject) {
                    const entries = Object.entries(value as Record<string, unknown>);
                    if (entries.length === 0) return null;
                    return (
                      <div key={key} className="mt-2 mb-1">
                        <div className="px-3 py-1.5">
                          <span className="text-xs font-semibold text-foreground uppercase tracking-wider">{key}</span>
                        </div>
                        {entries.map(([subKey, subVal]) => {
                          const isErrorsArray = subKey === "errors" && Array.isArray(subVal);
                          const subStr = subVal === null ? "null" : typeof subVal === "object" ? JSON.stringify(subVal, null, 2) : String(subVal);
                          return (
                            <div key={`${key}.${subKey}`} className="group flex items-start gap-3 rounded-lg px-3 py-1.5 hover:bg-muted/50 transition-colors ml-4">
                              <span className="text-xs text-muted-foreground font-mono w-28 shrink-0 pt-0.5 select-all">{subKey}</span>
                              <div className="flex-1 min-w-0">
                                {isErrorsArray ? (
                                  <div className="space-y-1">
                                    {(subVal as Array<{ message: string; at?: string }>).map((err, i) => (
                                      <div key={i} className="text-xs text-destructive font-mono bg-destructive/5 rounded px-2 py-1">
                                        <span>{err.message}</span>
                                        {err.at && <span className="text-destructive/60 ml-2">{new Date(err.at).toLocaleString("ru-RU")}</span>}
                                      </div>
                                    ))}
                                  </div>
                                ) : (
                                  <span className="text-sm font-mono break-all select-all">{subStr}</span>
                                )}
                              </div>
                              <button onClick={() => copyFieldValue(`${key}.${subKey}`, subStr)} className="opacity-0 group-hover:opacity-100 transition-opacity shrink-0 p-1 rounded hover:bg-muted" title="Копировать">
                                {copiedField === `${key}.${subKey}` ? <Check className="h-3 w-3 text-accent" /> : <Copy className="h-3 w-3 text-muted-foreground" />}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    );
                  }

                  const strVal = value === null ? "null" : String(value);
                  return (
                    <div key={key} className="group flex items-start gap-3 rounded-lg px-3 py-2 hover:bg-muted/50 transition-colors">
                      <span className="text-xs text-muted-foreground font-mono w-32 shrink-0 pt-0.5 select-all">{key}</span>
                      <div className="flex-1 min-w-0">
                        {isStatus ? <StatusBadge status={strVal} /> : isError ? (
                          <pre className="text-xs text-destructive font-mono whitespace-pre-wrap break-all leading-relaxed">{strVal}</pre>
                        ) : (
                          <span className="text-sm font-mono break-all select-all">{strVal}</span>
                        )}
                      </div>
                      <button onClick={() => copyFieldValue(key, strVal)} className="opacity-0 group-hover:opacity-100 transition-opacity shrink-0 p-1 rounded hover:bg-muted" title="Копировать">
                        {copiedField === key ? <Check className="h-3 w-3 text-accent" /> : <Copy className="h-3 w-3 text-muted-foreground" />}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
