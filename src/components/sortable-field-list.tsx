import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { DragHandle, FieldLayoutRow, type FieldItem } from "./field-layout-row";

function SortableRow({
  item,
  index,
  total,
  onMove,
  onSpan,
}: {
  item: FieldItem;
  index: number;
  total: number;
  onMove: (idx: number, dir: -1 | 1) => void;
  onSpan: (id: string, span: 1 | 2 | 3) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
  });

  return (
    <FieldLayoutRow
      ref={setNodeRef}
      item={item}
      index={index}
      total={total}
      onMove={onMove}
      onSpan={onSpan}
      isDragging={isDragging}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      dragHandle={<DragHandle attributes={attributes as unknown as Record<string, unknown>} listeners={listeners as unknown as Record<string, unknown>} />}
    />
  );
}

export function SortableFieldList({
  items,
  setItems,
  onSpan,
  onMove,
}: {
  items: FieldItem[];
  setItems: (items: FieldItem[]) => void;
  onSpan: (id: string, span: 1 | 2 | 3) => void;
  onMove: (idx: number, dir: -1 | 1) => void;
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const handleDragEnd = (e: DragEndEvent) => {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const oldIndex = items.findIndex((i) => i.id === active.id);
    const newIndex = items.findIndex((i) => i.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;
    setItems(arrayMove(items, oldIndex, newIndex));
  };

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
      <SortableContext items={items.map((i) => i.id)} strategy={verticalListSortingStrategy}>
        <div className="space-y-1.5">
          {items.map((it, idx) => (
            <SortableRow
              key={it.id}
              item={it}
              index={idx}
              total={items.length}
              onMove={onMove}
              onSpan={onSpan}
            />
          ))}
        </div>
      </SortableContext>
    </DndContext>
  );
}
