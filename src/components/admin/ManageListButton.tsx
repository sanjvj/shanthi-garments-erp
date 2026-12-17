import { useState } from "react";
import { Settings2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ManageOptionsDialog } from "@/components/admin/ManageOptionsDialog";

type Props = {
  listId: string;
  title: string;
  className?: string;
};

/**
 * Tiny ⚙️ button placed next to a dropdown. Opens the master list editor
 * for that list. Use this alongside shadcn <Select> (where SearchableSelect's
 * built-in manage button isn't available).
 */
export function ManageListButton({ listId, title, className }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className={`h-9 w-9 shrink-0 text-muted-foreground hover:text-foreground ${className ?? ""}`}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen(true);
        }}
        title={`Manage ${title}`}
        aria-label={`Manage ${title} options`}
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        <Settings2 className="h-4 w-4" />
      </Button>
      <ManageOptionsDialog open={open} onOpenChange={setOpen} listId={listId} title={title} />
    </>
  );
}
