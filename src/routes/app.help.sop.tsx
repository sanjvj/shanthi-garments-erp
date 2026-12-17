import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { BookOpen, Download, Info, Lightbulb, Printer, AlertTriangle, Search } from "lucide-react";

import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { SOP, type SopBlock, type SopPart, type SopSection } from "@/lib/sop-content";

export const Route = createFileRoute("/app/help/sop")({
  head: () => ({
    meta: [
      { title: "Help & SOP — Shanthi ERP" },
      { name: "description", content: "Standard Operating Procedure for Admin and Staff users." },
    ],
  }),
  component: SopPage,
});

function SopPage() {
  const [tab, setTab] = useState<"staff" | "admin" | "appendix">("staff");
  const [q, setQ] = useState("");

  const part = SOP.parts.find((p) => p.id === tab)!;

  const filteredSections = useMemo(() => filterSections(part.sections, q.trim().toLowerCase()), [part, q]);

  return (
    <div className="space-y-4">
      <header className="rounded-2xl border bg-card p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">{SOP.title}</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Standard Operating Procedure · v{SOP.version} · Updated {SOP.updated}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => window.print()}>
              <Printer className="mr-1.5 h-4 w-4" /> Print
            </Button>
            <Button asChild variant="default" size="sm">
              <a href="/AJ-ERP-SOP.pdf" target="_blank" rel="noreferrer">
                <Download className="mr-1.5 h-4 w-4" /> Download PDF
              </a>
            </Button>
            <Button asChild variant="outline" size="sm">
              <a href="/AJ-ERP-SOP.docx" target="_blank" rel="noreferrer">
                <Download className="mr-1.5 h-4 w-4" /> Download DOCX
              </a>
            </Button>
          </div>
        </div>
      </header>

      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)} className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList>
            <TabsTrigger value="staff">Staff SOP</TabsTrigger>
            <TabsTrigger value="admin">Admin SOP</TabsTrigger>
            <TabsTrigger value="appendix">Appendix</TabsTrigger>
          </TabsList>
          <div className="relative w-full max-w-sm">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search within this section…"
              aria-label="Search SOP sections"
              className="pl-8"
            />
          </div>
        </div>

        {SOP.parts.map((p) => (
          <TabsContent key={p.id} value={p.id} className="m-0">
            <PartView part={p} filtered={p.id === tab ? filteredSections : p.sections} query={q} />
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}

function PartView({ part, filtered, query }: { part: SopPart; filtered: SopSection[]; query: string }) {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[220px_1fr]">
      <aside className="lg:sticky lg:top-4 lg:max-h-[calc(100vh-7rem)] lg:overflow-auto">
        <div className="rounded-xl border bg-card p-3 shadow-sm">
          <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            Contents
          </div>
          <nav aria-label="Section contents" className="space-y-0.5">
            {filtered.map((s) => (
              <a
                key={s.id}
                href={`#${s.id}`}
                className="block rounded-md px-2 py-1.5 text-xs text-foreground hover:bg-muted"
              >
                {s.title}
              </a>
            ))}
            {filtered.length === 0 && (
              <div className="px-2 py-1.5 text-xs text-muted-foreground">No matches</div>
            )}
          </nav>
        </div>
      </aside>

      <main className="space-y-6">
        {part.intro && (
          <p className="rounded-lg border bg-muted/40 p-3 text-sm text-muted-foreground">{part.intro}</p>
        )}
        {filtered.map((s) => (
          <SectionView key={s.id} section={s} query={query} />
        ))}
        {filtered.length === 0 && (
          <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
            No sections match “{query}”.
          </div>
        )}
      </main>
    </div>
  );
}

function SectionView({ section, query }: { section: SopSection; query: string }) {
  return (
    <section id={section.id} className="scroll-mt-20 rounded-xl border bg-card p-5 shadow-sm">
      <div className="mb-3 flex items-center gap-2">
        <h2 className="font-display text-lg font-bold tracking-tight text-foreground">{section.title}</h2>
        <Badge variant="secondary" className="text-[10px] uppercase tracking-wider">
          §{section.id}
        </Badge>
      </div>
      <div className="space-y-3 text-sm leading-relaxed text-foreground">
        {section.blocks.map((b, i) => (
          <BlockView key={i} block={b} highlight={query} />
        ))}
      </div>
    </section>
  );
}

function BlockView({ block, highlight }: { block: SopBlock; highlight: string }) {
  switch (block.kind) {
    case "p":
      return <p>{hl(block.text, highlight)}</p>;
    case "bullets":
      return (
        <ul className="list-disc space-y-1 pl-5">
          {block.items.map((t, i) => (
            <li key={i}>{hl(t, highlight)}</li>
          ))}
        </ul>
      );
    case "steps":
      return (
        <ol className="list-decimal space-y-1 pl-5 marker:font-semibold marker:text-primary">
          {block.items.map((t, i) => (
            <li key={i}>{hl(t, highlight)}</li>
          ))}
        </ol>
      );
    case "callout": {
      const Icon = block.tone === "warn" ? AlertTriangle : block.tone === "tip" ? Lightbulb : Info;
      const tone =
        block.tone === "warn"
          ? "border-amber-300/50 bg-amber-50 text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-100"
          : block.tone === "tip"
            ? "border-emerald-300/50 bg-emerald-50 text-emerald-900 dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-100"
            : "border-sky-300/50 bg-sky-50 text-sky-900 dark:border-sky-500/40 dark:bg-sky-500/10 dark:text-sky-100";
      return (
        <div className={`flex items-start gap-2 rounded-lg border p-3 text-sm ${tone}`}>
          <Icon className="mt-0.5 h-4 w-4 shrink-0" />
          <div>{hl(block.text, highlight)}</div>
        </div>
      );
    }
    case "table":
      return (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-left text-xs">
            <thead className="bg-muted/60 text-foreground">
              <tr>
                {block.headers.map((h, i) => (
                  <th key={i} className="px-3 py-2 font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {block.rows.map((row, r) => (
                <tr key={r} className="even:bg-muted/20">
                  {row.map((cell, c) => (
                    <td key={c} className="px-3 py-2 align-top">
                      {hl(cell, highlight)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
  }
}

function hl(text: string, q: string) {
  if (!q) return text;
  const idx = text.toLowerCase().indexOf(q);
  if (idx === -1) return text;
  return (
    <>
      {text.slice(0, idx)}
      <mark className="rounded bg-yellow-200/70 px-0.5 dark:bg-yellow-400/30">
        {text.slice(idx, idx + q.length)}
      </mark>
      {text.slice(idx + q.length)}
    </>
  );
}

function filterSections(sections: SopSection[], q: string): SopSection[] {
  if (!q) return sections;
  return sections.filter((s) => {
    if (s.title.toLowerCase().includes(q)) return true;
    return s.blocks.some((b) => {
      switch (b.kind) {
        case "p":
        case "callout":
          return b.text.toLowerCase().includes(q);
        case "bullets":
        case "steps":
          return b.items.some((t) => t.toLowerCase().includes(q));
        case "table":
          return (
            b.headers.some((h) => h.toLowerCase().includes(q)) ||
            b.rows.some((r) => r.some((c) => c.toLowerCase().includes(q)))
          );
      }
    });
  });
}
