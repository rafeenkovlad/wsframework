import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { toast } from "sonner";
import {
  Play,
  Square,
  RotateCcw,
  KeyRound,
  Link2,
  Hash,
  Loader2,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Clock,
  Trash2,
  Copy,
  ArrowRightLeft,
  Server,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import AppNav from "@/components/AppNav";

type ActionType = "start" | "stop" | "reboot" | "delete" | "start_affordable" | "migrate" | "clone";

interface ServerStatus {
  can_start: boolean;
  is_enough_money_for_full_period: boolean;
  affordable_runtime_seconds: number;
}

const ACTIONS: {
  type: ActionType;
  label: string;
  icon: typeof Play;
  variant: "default" | "destructive" | "outline";
  confirm?: boolean;
}[] = [
  { type: "start", label: "Запустить", icon: Play, variant: "default" },
  { type: "start_affordable", label: "Запустить (баланс)", icon: Play, variant: "outline" },
  { type: "stop", label: "Остановить", icon: Square, variant: "destructive" },
  { type: "reboot", label: "Перезагрузить", icon: RotateCcw, variant: "outline" },
  { type: "clone", label: "Клонировать", icon: Copy, variant: "outline", confirm: true },
  { type: "migrate", label: "Миграция", icon: ArrowRightLeft, variant: "outline", confirm: true },
];

const formatDuration = (seconds: number) => {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (h > 0) return `${h}ч ${m}м`;
  return `${m}м`;
};

const getActionPayload = (type: ActionType) => {
  switch (type) {
    case "start":
      return { method: "POST", path: "actions", body: { status: 2 } };
    case "start_affordable":
      return { method: "POST", path: "actions", body: { status: 2, run_on_affordable_time: true } };
    case "stop":
      return { method: "POST", path: "actions", body: { status: -1 } };
    case "reboot":
      return { method: "POST", path: "actions", body: { status: "REBOOT" } };
    case "delete":
      return { method: "POST", path: "actions", body: { status: -3 } };
    case "migrate":
      return { method: "POST", path: "migrate", body: {} };
    case "clone":
      return { method: "POST", path: "clone", body: {} };
  }
};

const ServerControl = () => {
  const [apiUrl, setApiUrl] = useState(() => localStorage.getItem("srv_api_url") || "");
  const [apiToken, setApiToken] = useState(() => localStorage.getItem("srv_api_token") || "");
  const [serverId, setServerId] = useState(() => localStorage.getItem("srv_server_id") || "");

  const updateApiUrl = (v: string) => { setApiUrl(v); localStorage.setItem("srv_api_url", v); };
  const updateApiToken = (v: string) => { setApiToken(v); localStorage.setItem("srv_api_token", v); };
  const updateServerId = (v: string) => { setServerId(v); localStorage.setItem("srv_server_id", v); };

  const [loading, setLoading] = useState<ActionType | null>(null);
  const [statusLoading, setStatusLoading] = useState(false);
  const [serverStatus, setServerStatus] = useState<ServerStatus | null>(null);

  const isConnected = Boolean(apiUrl && apiToken && serverId);

  const buildUrl = (path: string) => {
    const base = apiUrl.replace(/\/+$/, "");
    return import.meta.env.DEV ? `/proxy-api${path}` : `${base}${path}`;
  };

  const handleRefreshStatus = async () => {
    if (!isConnected) return;
    setStatusLoading(true);
    try {
      const res = await fetch(buildUrl(`/api/v2/cloud-servers/${serverId}/status/`), {
        method: "GET",
        headers: { Authorization: `Token ${apiToken}` },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text()}`);
      const data: ServerStatus = await res.json();
      setServerStatus(data);
      toast.success("Статус обновлён", { description: `Сервер #${serverId}` });
    } catch (err: any) {
      toast.error("Ошибка получения статуса", { description: err?.message ?? "Неизвестная ошибка" });
    } finally {
      setStatusLoading(false);
    }
  };

  const handleAction = async (actionType: ActionType) => {
    if (!isConnected) return;
    setLoading(actionType);
    const payload = getActionPayload(actionType);
    const url = buildUrl(`/api/v2/cloud-servers/${serverId}/${payload.path}/`);
    const label = ACTIONS.find((a) => a.type === actionType)?.label ?? actionType;

    try {
      const res = await fetch(url, {
        method: payload.method,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Token ${apiToken}`,
        },
        body: JSON.stringify(payload.body),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text()}`);
      toast.success(`Команда «${label}» отправлена`, { description: `Сервер #${serverId}` });
    } catch (err: any) {
      toast.error(`Ошибка: ${label}`, { description: err?.message ?? "Неизвестная ошибка" });
    } finally {
      setLoading(null);
    }
  };

  const renderActionButton = (action: (typeof ACTIONS)[number]) => {
    const Icon = action.icon;
    const isLoading = loading === action.type;

    const btn = (
      <Button
        key={action.type}
        variant={action.variant}
        disabled={!isConnected || loading !== null}
        onClick={action.confirm ? undefined : () => handleAction(action.type)}
        className="gap-2"
      >
        {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Icon className="h-4 w-4" />}
        {action.label}
      </Button>
    );

    if (action.confirm) {
      return (
        <AlertDialog key={action.type}>
          <AlertDialogTrigger asChild>{btn}</AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Подтверждение: {action.label}</AlertDialogTitle>
              <AlertDialogDescription>
                Вы уверены, что хотите выполнить «{action.label}» для сервера #{serverId}? Это действие необратимо.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Отмена</AlertDialogCancel>
              <AlertDialogAction onClick={() => handleAction(action.type)}>
                {action.label}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      );
    }

    return btn;
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <AppNav />

      {/* Header bar like Queue page */}
      <div className="border-b border-border bg-card/60">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-primary/10 flex items-center justify-center">
            <Server className="h-4.5 w-4.5 text-primary" />
          </div>
          <div>
            <h1 className="text-base font-semibold text-foreground leading-tight">Server Control</h1>
            <p className="text-xs text-muted-foreground">Управление облачным сервером intelion.cloud</p>
          </div>
          {isConnected && (
            <div className="ml-auto flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={handleRefreshStatus} disabled={statusLoading} className="gap-1.5">
                <RefreshCw className={`h-3.5 w-3.5 ${statusLoading ? "animate-spin" : ""}`} />
                Обновить
              </Button>
            </div>
          )}
        </div>
      </div>

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 py-6 space-y-5">
        {/* Connection */}
        <div className="rounded-2xl border border-border bg-card shadow-sm shadow-black/[0.03]">
          <div className="p-5 pb-4 flex items-center gap-2.5">
            <KeyRound className="h-4 w-4 text-muted-foreground" />
            <span className="text-sm font-medium text-foreground">Подключение к API</span>
          </div>
          <div className="px-5 pb-5 grid gap-4">
            <div className="grid gap-1.5">
              <Label htmlFor="srv-api" className="text-xs text-muted-foreground flex items-center gap-1.5">
                <Link2 className="h-3 w-3" /> API URL
              </Label>
              <Input id="srv-api" placeholder="https://api.example.com" value={apiUrl} onChange={(e) => updateApiUrl(e.target.value)} className="h-9 text-sm" />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="srv-token" className="text-xs text-muted-foreground flex items-center gap-1.5">
                <KeyRound className="h-3 w-3" /> API Token
              </Label>
              <Input id="srv-token" type="password" placeholder="Ваш токен авторизации" value={apiToken} onChange={(e) => updateApiToken(e.target.value)} className="h-9 text-sm" />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="srv-id" className="text-xs text-muted-foreground flex items-center gap-1.5">
                <Hash className="h-3 w-3" /> Server ID
              </Label>
              <Input id="srv-id" placeholder="123456" value={serverId} onChange={(e) => updateServerId(e.target.value)} className="h-9 text-sm" />
            </div>
          </div>
        </div>

        {/* Status */}
        {serverStatus && (
          <Card className="rounded-2xl border-border shadow-sm shadow-black/[0.03] p-5">
            <p className="text-sm font-medium text-foreground mb-3">Статус сервера</p>
            <div className="grid gap-2 text-sm">
              <div className="flex items-center gap-2">
                {serverStatus.can_start ? <CheckCircle2 className="h-4 w-4 text-green-500" /> : <XCircle className="h-4 w-4 text-destructive" />}
                <span className="text-muted-foreground">Можно запустить:</span>
                <span className="font-medium text-foreground">{serverStatus.can_start ? "Да" : "Нет"}</span>
              </div>
              <div className="flex items-center gap-2">
                {serverStatus.is_enough_money_for_full_period ? <CheckCircle2 className="h-4 w-4 text-green-500" /> : <XCircle className="h-4 w-4 text-destructive" />}
                <span className="text-muted-foreground">Баланс на полный период:</span>
                <span className="font-medium text-foreground">{serverStatus.is_enough_money_for_full_period ? "Да" : "Нет"}</span>
              </div>
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-muted-foreground" />
                <span className="text-muted-foreground">Доступное время:</span>
                <span className="font-medium text-foreground">{formatDuration(serverStatus.affordable_runtime_seconds)}</span>
              </div>
            </div>
          </Card>
        )}

        {/* Actions */}
        <Card className="rounded-2xl border-border shadow-sm shadow-black/[0.03] p-5">
          <p className="text-sm font-medium text-foreground mb-4">Управление сервером</p>
          <div className="flex flex-wrap gap-3">
            {ACTIONS.map(renderActionButton)}
          </div>
          {!isConnected && (
            <p className="text-xs text-muted-foreground mt-3">
              Заполните все поля подключения выше, чтобы управлять сервером.
            </p>
          )}
        </Card>
      </main>
    </div>
  );
};

export default ServerControl;
