import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Copy, Check, AlertCircle } from "lucide-react";

interface ErrorDetailDialogProps {
  error: string;
  jobId?: string;
}

export function ErrorDetailTrigger({ error, jobId }: ErrorDetailDialogProps) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  if (!error) return <span className="text-muted-foreground">—</span>;

  const handleCopy = async () => {
    await navigator.clipboard.writeText(error);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="text-left text-xs text-destructive hover:underline cursor-pointer truncate block max-w-[250px]"
        title="Нажмите для просмотра"
      >
        {error}
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <AlertCircle className="h-4 w-4" />
              Ошибка
            </DialogTitle>
          </DialogHeader>
          {jobId && (
            <p className="text-xs text-muted-foreground font-mono">
              Job: {jobId}
            </p>
          )}
          <div className="relative">
            <pre className="text-sm whitespace-pre-wrap break-all bg-muted/50 border rounded-md p-4 max-h-[300px] overflow-auto font-mono leading-relaxed">
              {error}
            </pre>
            <Button
              variant="ghost"
              size="icon"
              className="absolute top-2 right-2 h-7 w-7"
              onClick={handleCopy}
              title="Копировать"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-green-500" /> : <Copy className="h-3.5 w-3.5" />}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
