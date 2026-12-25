import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";

interface StageNode {
  id: string;
  label: string;
  type: "normal" | "error" | "success" | "restart";
}

interface StageGroup {
  title: string;
  nodes: StageNode[];
}

const FFMPEG_PIPELINE: StageGroup[] = [
  {
    title: "S3 Download",
    nodes: [
      { id: "s3_download_pending", label: "Ожид. скачивания", type: "normal" },
      { id: "s3_downloading", label: "Скачивание", type: "normal" },
      { id: "s3_download_failed", label: "Ошибка скач.", type: "error" },
      { id: "s3_download_restarted", label: "Перезапуск", type: "restart" },
    ],
  },
  {
    title: "FFmpeg",
    nodes: [
      { id: "pending", label: "В очереди", type: "normal" },
      { id: "processing", label: "Конвертация", type: "normal" },
      { id: "failed", label: "Ошибка", type: "error" },
      { id: "processing_restarted", label: "Перезапуск", type: "restart" },
    ],
  },
  {
    title: "S3 Upload",
    nodes: [
      { id: "s3_upload_pending", label: "Ожид. загрузки", type: "normal" },
      { id: "s3_uploading", label: "Загрузка", type: "normal" },
      { id: "s3_upload_failed", label: "Ошибка загр.", type: "error" },
      { id: "s3_upload_restarted", label: "Перезапуск", type: "restart" },
    ],
  },
  {
    title: "Результат",
    nodes: [
      { id: "completed", label: "Готово", type: "success" },
      { id: "cancelled", label: "Отменено", type: "normal" },
    ],
  },
];

const BROWSERLESS_PIPELINE: StageGroup[] = [
  {
    title: "Browserless",
    nodes: [
      { id: "browserless_pending", label: "В очереди", type: "normal" },
      { id: "browserless_processing", label: "Обработка", type: "normal" },
      { id: "browserless_failed", label: "Ошибка", type: "error" },
      { id: "browserless_processing_restarted", label: "Перезапуск", type: "restart" },
    ],
  },
  {
    title: "S3 Upload",
    nodes: [
      { id: "browserless_s3_upload_pending", label: "Ожид. загрузки", type: "normal" },
      { id: "browserless_s3_uploading", label: "Загрузка", type: "normal" },
      { id: "browserless_s3_upload_failed", label: "Ошибка загр.", type: "error" },
      { id: "browserless_s3_upload_restarted", label: "Перезапуск", type: "restart" },
    ],
  },
  {
    title: "Результат",
    nodes: [
      { id: "browserless_completed", label: "Готово", type: "success" },
      { id: "browserless_cancelled", label: "Отменено", type: "normal" },
    ],
  },
];

export const PIPELINE_CONFIGS = {
  ffmpeg: { pipeline: FFMPEG_PIPELINE, summary: "S3 → FFmpeg → S3 → Done" },
  browserless: { pipeline: BROWSERLESS_PIPELINE, summary: "Browserless → S3 → Done" },
} as const;

const NODE_STYLES: Record<string, string> = {
  normal: "bg-secondary text-secondary-foreground border-border",
  error: "bg-destructive/10 text-destructive border-destructive/30",
  success: "bg-accent/10 text-accent border-accent/30",
  restart: "bg-primary/8 text-primary border-primary/20",
};

interface PipelineDiagramProps {
  byStatus?: Record<string, number>;
  variant?: "ffmpeg" | "browserless";
}

export default function PipelineDiagram({ byStatus, variant = "ffmpeg" }: PipelineDiagramProps) {
  const [open, setOpen] = useState(false);
  const config = PIPELINE_CONFIGS[variant];

  return (
    <div className="rounded-2xl border border-border bg-card shadow-sm shadow-black/[0.03] overflow-hidden">
      <button
        onClick={() => setOpen(!open)}
        className="w-full px-5 py-3.5 flex items-center justify-between hover:bg-secondary/40 transition-colors"
      >
        <div className="flex items-center gap-2.5">
          <div className="h-2 w-2 rounded-full bg-primary/60" />
          <span className="text-sm font-semibold text-card-foreground">Пайплайн обработки</span>
          <span className="text-xs text-muted-foreground">{config.summary}</span>
        </div>
        {open ? (
          <ChevronUp className="h-4 w-4 text-muted-foreground" />
        ) : (
          <ChevronDown className="h-4 w-4 text-muted-foreground" />
        )}
      </button>

      {open && (
        <div className="px-5 pb-5 pt-1 animate-fade-in">
          <div className="relative flex items-start gap-0 overflow-x-auto pb-2">
            {config.pipeline.map((group, gi) => (
              <div key={group.title} className="flex items-start shrink-0">
                <div className="flex flex-col items-center">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                    {group.title}
                  </span>
                  <div className="flex flex-col gap-1.5">
                    {group.nodes.map((node, ni) => {
                      const count = byStatus?.[node.id] ?? 0;
                      const isMainFlow = ni < 2 || node.type === "success";
                      return (
                        <div
                          key={node.id}
                          className={`
                            relative flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium
                            transition-all
                            ${NODE_STYLES[node.type]}
                            ${isMainFlow ? "opacity-100" : "opacity-70"}
                          `}
                        >
                          {count > 0 && (
                            <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary text-[9px] font-bold text-primary-foreground px-1">
                              {count}
                            </span>
                          )}
                          <span className="whitespace-nowrap">{node.label}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {gi < config.pipeline.length - 1 && (
                  <div className="flex items-center self-center pt-5 px-2">
                    <div className="w-6 h-px bg-border" />
                    <div className="w-0 h-0 border-t-[4px] border-t-transparent border-b-[4px] border-b-transparent border-l-[6px] border-l-muted-foreground/40" />
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="mt-3 pt-3 border-t border-border flex flex-wrap gap-4 text-[10px] text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-secondary-foreground/40" /> Основной поток
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-destructive/60" /> Ошибка
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-primary/60" /> Перезапуск
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-accent/60" /> Завершено
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
