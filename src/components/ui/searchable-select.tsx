import * as React from "react";
import { Check, ChevronsUpDown, Settings2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ManageOptionsDialog } from "@/components/admin/ManageOptionsDialog";

type Props = {
  id?: string;
  value: string;
  onChange: (v: string) => void;
  options: string[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  disabled?: boolean;
  className?: string;
  /** Optional: enable inline "manage list" gear button next to the trigger. */
  listId?: string;
  listTitle?: string;
};

/**
 * SearchableSelect — combobox built on Popover + cmdk.
 * When `listId` + `listTitle` are provided, renders a ⚙️ button next to the
 * trigger that opens the master-list editor for that list.
 */
export function SearchableSelect({
  id,
  value,
  onChange,
  options,
  placeholder = "Select…",
  searchPlaceholder = "Search…",
  emptyText = "No matches",
  disabled,
  className,
  listId,
  listTitle,
}: Props) {
  const [open, setOpen] = React.useState(false);
  const [manageOpen, setManageOpen] = React.useState(false);
  const showManage = Boolean(listId && listTitle);

  const popover = (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          disabled={disabled}
          className={cn(
            "h-9 w-full justify-between bg-background font-normal",
            !value && "text-muted-foreground",
            className,
          )}
        >
          <span className="truncate">{value || placeholder}</span>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className="w-[--radix-popover-trigger-width] p-0"
        align="start"
      >
        <Command
          filter={(itemValue, search) =>
            itemValue.toLowerCase().includes(search.toLowerCase()) ? 1 : 0
          }
        >
          <CommandInput placeholder={searchPlaceholder} className="h-9" />
          <CommandList>
            <CommandEmpty>{emptyText}</CommandEmpty>
            {options.length > 0 && (
              <CommandGroup>
                {options.map((o) => (
                  <CommandItem
                    key={o}
                    value={o}
                    onSelect={() => {
                      onChange(o);
                      setOpen(false);
                    }}
                  >
                    <Check
                      className={cn(
                        "mr-2 h-4 w-4",
                        value === o ? "opacity-100" : "opacity-0",
                      )}
                    />
                    {o}
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );

  if (!showManage) return popover;

  return (
    <>
      <div className="flex w-full items-center gap-1">
        <div className="min-w-0 flex-1">{popover}</div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-9 w-9 shrink-0 text-muted-foreground hover:text-foreground"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setManageOpen(true);
          }}
          title={`Manage ${listTitle}`}
          aria-label={`Manage ${listTitle} options`}
          aria-haspopup="dialog"
          aria-expanded={manageOpen}
          disabled={disabled}
        >
          <Settings2 className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>
      <ManageOptionsDialog
        open={manageOpen}
        onOpenChange={setManageOpen}
        listId={listId!}
        title={listTitle!}
      />
    </>
  );
}
