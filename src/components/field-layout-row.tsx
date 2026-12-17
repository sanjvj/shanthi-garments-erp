import { forwardRef, type CSSProperties, type HTMLAttributes, type ReactNode } from "react";
import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";
import { Button } from "@/components/ui/button";

export type FieldItem = {
  id: string;
  key: string;
  label: string;
  data_type: string;
  span: 1 | 2 | 3;
};

type Props = {
  item: FieldItem;
  index: number;
  total: number;
  onMove: (idx: number, dir: -1 | 1) => void;
  onSpan: (id: string, span: 1 | 2 | 3) => void;
  /** Show drag handle (desktop / sortable contexts). */
  dragHandle?: ReactNode;
  style?: CSSProperties;
  isDragging?: boolean;
} & Omit<HTMLAttributes<HTMLDivElement>, "style">;

export const FieldLayoutRow = forwardRef<HTMLDivElement, Props>(function FieldLayoutRow(
  { item, index, total, onMove, onSpan, dragHandle, style, isDragging, className, ...rest },
  ref,
) {
  return (
    <div
      ref={ref}
      style={style}
      className={[
        "flex items-center gap-2 rounded-md border border-border bg-background px-2 py-1.5",
        isDragging ? "opacity-50 ring-2 ring-primary/40" : "",
        className ?? "",
      ].join(" ")}
      {...rest}
    >
      {dragHandle ?? null}
      <div className="flex flex-col">
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="h-5 w-5"
          disabled={index === 0}
          onClick={() => onMove(index, -1)}
          title="Move up"
        >
          <ArrowUp className="h-3 w-3" />
        </Button>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="h-5 w-5"
          disabled={index === total - 1}
          onClick={() => onMove(index, 1)}
          title="Move down"
        >
          <ArrowDown className="h-3 w-3" />
        </Button>
      </div>
      <div className="flex-1 truncate text-sm">
        <span className="font-medium">{item.label}</span>
        <span className="ml-2 text-[10px] text-muted-foreground">{item.key}</span>
        <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-[9px] uppercase tracking-wider text-muted-foreground">
          {item.data_type}
        </span>
      </div>
      <div className="flex items-center gap-1">
        <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Width</span>
        {[1, 2, 3].map((w) => (
          <Button
            key={w}
            type="button"
            size="sm"
            variant={item.span === w ? "default" : "outline"}
            className="h-7 w-7 p-0 text-xs"
            onClick={() => onSpan(item.id, w as 1 | 2 | 3)}
          >
            {w}
          </Button>
        ))}
      </div>
    </div>
  );
});

export function DragHandle({
  attributes,
  listeners,
}: {
  attributes?: Record<string, unknown> | object;
  listeners?: Record<string, unknown> | object;
}) {
  return (
    <button
      type="button"
      className="hidden h-7 w-5 cursor-grab items-center justify-center rounded text-muted-foreground hover:text-foreground active:cursor-grabbing md:flex"
      aria-label="Drag to reorder"
      {...(attributes ?? {})}
      {...(listeners ?? {})}
    >
      <GripVertical className="h-4 w-4" />
    </button>
  );
}
