import { useState, useEffect } from "react";
import { Zap, Globe, Server } from "lucide-react";
import AppNav from "@/components/AppNav";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import FfmpegQueueTab from "@/components/FfmpegQueueTab";
import BrowserlessQueueTab from "@/components/BrowserlessQueueTab";

export default function QueuePage() {
  const [activeTab, setActiveTab] = useState(() => localStorage.getItem("queue_active_tab") || "ffmpeg");
  const [queueUrl, setQueueUrl] = useState(() => localStorage.getItem("queue_url") || "");
  const [apiKey, setApiKey] = useState(() => localStorage.getItem("queue_api_key") || "");

  useEffect(() => {
    if (queueUrl) localStorage.setItem("queue_url", queueUrl);
  }, [queueUrl]);

  useEffect(() => {
    if (apiKey) localStorage.setItem("queue_api_key", apiKey);
    else localStorage.removeItem("queue_api_key");
  }, [apiKey]);

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <AppNav />

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 py-6 space-y-5">
        {/* Shared connection */}
        <div className="rounded-2xl border border-border bg-card shadow-sm shadow-black/[0.03] p-5">
          <div className="flex items-center gap-2.5 mb-3">
            <div className="h-8 w-8 rounded-lg bg-secondary flex items-center justify-center">
              <Server className="h-4 w-4 text-muted-foreground" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-card-foreground">Подключение</h2>
              <p className="text-xs text-muted-foreground">Общий URL для всех очередей</p>
            </div>
          </div>
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="space-y-1.5 flex-1 max-w-md">
              <Label htmlFor="queueUrl" className="text-xs">Queue API URL</Label>
              <Input
                id="queueUrl"
                placeholder="http://localhost:8091"
                value={queueUrl}
                onChange={(e) => setQueueUrl(e.target.value)}
                className="h-9 text-sm bg-background"
              />
            </div>
            <div className="space-y-1.5 flex-1 max-w-xs">
              <Label htmlFor="apiKey" className="text-xs">API Key (x-api-key)</Label>
              <Input
                id="apiKey"
                type="password"
                placeholder="опционально"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                className="h-9 text-sm bg-background"
              />
            </div>
          </div>
        </div>

        {/* Tabs */}
        <Tabs
          value={activeTab}
          onValueChange={(v) => {
            setActiveTab(v);
            localStorage.setItem("queue_active_tab", v);
          }}
          className="space-y-6"
        >
          <TabsList className="h-10">
            <TabsTrigger value="ffmpeg" className="gap-1.5 text-xs px-4">
              <Zap className="h-3.5 w-3.5" />
              FFmpeg
            </TabsTrigger>
            <TabsTrigger value="browserless" className="gap-1.5 text-xs px-4">
              <Globe className="h-3.5 w-3.5" />
              Browserless
            </TabsTrigger>
          </TabsList>

          <TabsContent value="ffmpeg">
            <FfmpegQueueTab queueUrl={queueUrl} apiKey={apiKey} />
          </TabsContent>

          <TabsContent value="browserless">
            <BrowserlessQueueTab queueUrl={queueUrl} apiKey={apiKey} />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
