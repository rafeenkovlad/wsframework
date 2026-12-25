import { useState } from "react";
import FileUploadForm from "@/components/FileUploadForm";
import FileViewForm from "@/components/FileViewForm";
import ReportViewer from "@/components/ReportViewer";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Upload, Eye, KeyRound, FileText } from "lucide-react";
import AppNav from "@/components/AppNav";

const Index = () => {
  const [baseUrl, setBaseUrl] = useState(() => localStorage.getItem("s3_base_url") || "");
  const [token, setToken] = useState(() => localStorage.getItem("s3_token") || "");

  const updateBaseUrl = (v: string) => { setBaseUrl(v); localStorage.setItem("s3_base_url", v); };
  const updateToken = (v: string) => { setToken(v); localStorage.setItem("s3_token", v); };
  const isConnected = Boolean(baseUrl && token);

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* Header */}
      <AppNav />

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 py-8 space-y-6">
        {/* Connection settings — collapsible feel */}
        <div className="rounded-2xl border border-border bg-card shadow-sm shadow-black/[0.03] animate-slide-up">
          <div className="p-5 pb-4 flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-secondary flex items-center justify-center">
              <KeyRound className="h-4 w-4 text-muted-foreground" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-card-foreground">Подключение</h2>
              <p className="text-xs text-muted-foreground">API endpoint и авторизация</p>
            </div>
          </div>
          <div className="px-5 pb-5 grid sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="baseUrl" className="text-xs">Base URL</Label>
              <Input
                id="baseUrl"
                placeholder="https://api.example.com/rpc"
                value={baseUrl}
                onChange={(e) => updateBaseUrl(e.target.value)}
                className="h-9 text-sm bg-background"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="token" className="text-xs">Bearer Token</Label>
              <Input
                id="token"
                type="password"
                placeholder="••••••••••••"
                value={token}
                onChange={(e) => updateToken(e.target.value)}
                className="h-9 text-sm bg-background"
              />
            </div>
          </div>
        </div>

        {/* Main tabs */}
        <div className="animate-slide-up" style={{ animationDelay: "80ms" }}>
          <Tabs defaultValue="upload" className="w-full">
            <TabsList className="w-full grid grid-cols-3 h-11 rounded-xl bg-secondary/60 p-1">
              <TabsTrigger
                value="upload"
                className="rounded-lg text-sm font-medium data-[state=active]:bg-card data-[state=active]:shadow-sm gap-2"
              >
                <Upload className="h-3.5 w-3.5" />
                Загрузка
              </TabsTrigger>
              <TabsTrigger
                value="view"
                className="rounded-lg text-sm font-medium data-[state=active]:bg-card data-[state=active]:shadow-sm gap-2"
              >
                <Eye className="h-3.5 w-3.5" />
                Просмотр
              </TabsTrigger>
              <TabsTrigger
                value="report"
                className="rounded-lg text-sm font-medium data-[state=active]:bg-card data-[state=active]:shadow-sm gap-2"
              >
                <FileText className="h-3.5 w-3.5" />
                Отчёты
              </TabsTrigger>
            </TabsList>

            <TabsContent value="upload" className="mt-4">
              <FileUploadForm baseUrl={baseUrl} token={token} />
            </TabsContent>

            <TabsContent value="view" className="mt-4">
              <FileViewForm baseUrl={baseUrl} token={token} />
            </TabsContent>

            <TabsContent value="report" className="mt-4">
              <ReportViewer baseUrl={baseUrl} token={token} />
            </TabsContent>
          </Tabs>
        </div>
      </main>
    </div>
  );
};

export default Index;
