import { MessageCircle, Copy, Check } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

type Props = {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  filename: string | null;
  summaryText: string;
};

export function ExportShareDialog({ open, onOpenChange, filename, summaryText }: Props) {
  const [copied, setCopied] = useState(false);

  const onWhatsApp = () => {
    const url = `https://wa.me/?text=${encodeURIComponent(summaryText)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(summaryText);
      setCopied(true);
      toast.success("Summary copied");
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("Could not copy");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>PDF ready to share</DialogTitle>
          <DialogDescription>
            {filename ? (
              <>
                Downloaded <span className="font-mono text-xs">{filename}</span>. Choose how
                you&#39;d like to share it with the weaver.
              </>
            ) : (
              "Choose how you'd like to share it with the weaver."
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-md border border-border bg-muted/40 p-3 text-xs whitespace-pre-wrap text-muted-foreground max-h-44 overflow-auto">
          {summaryText}
        </div>

        <DialogFooter className="flex-col sm:flex-row gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={onCopy}
            className="sm:flex-1"
          >
            {copied ? <Check className="mr-2 h-4 w-4" /> : <Copy className="mr-2 h-4 w-4" />}
            Copy summary
          </Button>
          <Button
            type="button"
            onClick={onWhatsApp}
            className="sm:flex-1 bg-[#25D366] hover:bg-[#1ebd58] text-white"
          >
            <MessageCircle className="mr-2 h-4 w-4" />
            Share on WhatsApp
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
