import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { MasterListEditor } from "@/components/admin/MasterListEditor";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  listId: string;
  title: string;
  description?: string;
};

export function ManageOptionsDialog({ open, onOpenChange, listId, title, description }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl p-0 overflow-hidden">
        <DialogHeader className="px-5 pt-5">
          <DialogTitle>Manage {title}</DialogTitle>
          <DialogDescription>
            {description ?? "Add, rename, archive, or delete options. Changes apply instantly to every form using this list."}
          </DialogDescription>
        </DialogHeader>
        <div className="p-3">
          <MasterListEditor listId={listId} title={title} />
        </div>
      </DialogContent>
    </Dialog>
  );
}
