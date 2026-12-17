import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth";
import { MasterListEditor } from "@/components/admin/MasterListEditor";
import {
  Palette,
  FlaskConical,
  Users,
  MessageSquare,
  Package,
  Building2,
  Factory,
  Tag,
  PenTool,
  Scissors,
  Layers,
  ListChecks,
  type LucideIcon,
} from "lucide-react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";

type Category = {
  key: string;
  label: string;
  icon: LucideIcon;
  listId: string;
  description: string;
};

const CATEGORIES: Category[] = [
  {
    key: "colours",
    label: "Colours",
    icon: Palette,
    listId: "3e9778f1-a658-49c4-930d-74024c1e7d53",
    description: "Used by the Dyeing colour selector.",
  },
  {
    key: "staff",
    label: "Staff",
    icon: Users,
    listId: "b1111111-0000-4000-8000-000000000001",
    description: "People shown in the Person dropdown across entry forms.",
  },
  {
    key: "remarks",
    label: "Remarks",
    icon: MessageSquare,
    listId: "a1b2c3d4-0001-4000-8000-000000000001",
    description: "Result remarks on Dying Log rows (e.g. Match / Unmatch).",
  },
  {
    key: "process",
    label: "Dye Process",
    icon: FlaskConical,
    listId: "d1111111-0000-4000-8000-000000000011",
    description: "1st / 2nd / 3rd process labels used in dyeing entries.",
  },
  {
    key: "dye-main",
    label: "Dye Main Category",
    icon: ListChecks,
    listId: "d1111111-0000-4000-8000-000000000010",
    description: "Main categories used by the Dying Log.",
  },
  {
    key: "out-type",
    label: "Out Type",
    icon: Package,
    listId: "0ee1bd43-714a-46e0-aa01-23cd53b18b0d",
    description: "Outward dispatch types for dyeing.",
  },
  {
    key: "outsource-vendors",
    label: "Outsource Vendors",
    icon: Building2,
    listId: "b1111111-0000-4000-8000-000000000002",
    description: "Vendor names shown in the Outsource entry.",
  },
  {
    key: "mills",
    label: "Mills",
    icon: Factory,
    listId: "2aa8a486-6ff5-4776-aa95-ed1ecb807403",
    description: "Mills used across Pakkal / yarn entries.",
  },
  {
    key: "designs",
    label: "Designs",
    icon: PenTool,
    listId: "11111111-aaaa-4000-8000-000000000001",
    description: "Design names used across the workshop.",
  },
  {
    key: "weavers",
    label: "Weavers",
    icon: Scissors,
    listId: "11111111-aaaa-4000-8000-000000000003",
    description: "Weavers shown in production entries.",
  },
  {
    key: "yarn-sub",
    label: "Yarn Sub-Category",
    icon: Layers,
    listId: "11111111-aaaa-4000-8000-000000000002",
    description: "Sub-categories used in yarn entries.",
  },
  {
    key: "pakkal-names",
    label: "Pakkal Names",
    icon: Tag,
    listId: "c1111111-0000-4000-8000-000000000002",
    description: "Pakkal names used in Pakkal entries.",
  },
];

export const Route = createFileRoute("/app/admin/master-data")({
  component: MasterDataPage,
});

function MasterDataPage() {
  const { role } = useAuth();
  if (role && role !== "admin") return <Navigate to="/app" />;

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 p-6">
      <header className="space-y-1">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
          <span>Admin</span>
          <span>/</span>
          <span>Master Data</span>
        </div>
        <h1 className="font-display text-2xl font-bold tracking-tight">Master Data</h1>
        <p className="text-sm text-muted-foreground">
          Manage the dropdown options used across the workshop. Archived entries
          stay on historical rows but disappear from new-entry dropdowns.
        </p>
      </header>

      <Tabs defaultValue={CATEGORIES[0].key} className="w-full">
        <div className="overflow-x-auto">
          <TabsList className="inline-flex h-auto w-max flex-nowrap gap-1 p-1">
            {CATEGORIES.map((c) => {
              const Icon = c.icon;
              return (
                <TabsTrigger
                  key={c.key}
                  value={c.key}
                  className="flex items-center gap-1.5 whitespace-nowrap text-xs"
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{c.label}</span>
                </TabsTrigger>
              );
            })}
          </TabsList>
        </div>

        {CATEGORIES.map((c) => (
          <TabsContent key={c.key} value={c.key} className="mt-4">
            <MasterListEditor
              listId={c.listId}
              title={c.label}
              description={c.description}
            />
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}
