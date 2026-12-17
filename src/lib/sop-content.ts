// Single source of truth for the Standard Operating Procedure.
// Consumed by:
//   - src/routes/app.help.sop.tsx        (in-app help page)
//   - scripts/build-sop.ts               (DOCX + PDF generator)

export type SopBlock =
  | { kind: "p"; text: string }
  | { kind: "steps"; items: string[] }
  | { kind: "bullets"; items: string[] }
  | { kind: "callout"; tone: "info" | "warn" | "tip"; text: string }
  | { kind: "table"; headers: string[]; rows: string[][] };

export type SopSection = {
  id: string;
  title: string;
  blocks: SopBlock[];
  sub?: SopSection[];
};

export type SopPart = {
  id: "staff" | "admin" | "appendix";
  title: string;
  intro?: string;
  sections: SopSection[];
};

export type SopDoc = {
  title: string;
  version: string;
  updated: string;
  parts: SopPart[];
};

// Helpers ------------------------------------------------------------
const p = (text: string): SopBlock => ({ kind: "p", text });
const steps = (...items: string[]): SopBlock => ({ kind: "steps", items });
const bullets = (...items: string[]): SopBlock => ({ kind: "bullets", items });
const info = (text: string): SopBlock => ({ kind: "callout", tone: "info", text });
const warn = (text: string): SopBlock => ({ kind: "callout", tone: "warn", text });
const tip = (text: string): SopBlock => ({ kind: "callout", tone: "tip", text });
const table = (headers: string[], rows: string[][]): SopBlock => ({ kind: "table", headers, rows });

// Reusable per-module section template -------------------------------
type ModuleSpec = {
  id: string;
  title: string;
  purpose: string;
  whoCanUse: { admin: string; staff: string };
  workflow: string[];
  addEntry?: { fields: [string, string, string][]; notes?: string[] };
  editDelete?: string[];
  bulk?: string[];
  manageLists?: string[];
  kpis?: string[];
  pitfalls?: string[];
};

function moduleSection(m: ModuleSpec): SopSection {
  const blocks: SopBlock[] = [
    p(m.purpose),
    table(
      ["Role", "What they can do"],
      [
        ["Admin", m.whoCanUse.admin],
        ["Staff", m.whoCanUse.staff],
      ],
    ),
    { kind: "p", text: "Daily workflow" } as SopBlock,
    steps(...m.workflow),
  ];
  if (m.addEntry) {
    blocks.push(p("Add Entry — required fields"));
    blocks.push(
      table(
        ["Field", "Required?", "Notes"],
        m.addEntry.fields,
      ),
    );
    if (m.addEntry.notes?.length) blocks.push(bullets(...m.addEntry.notes));
  }
  if (m.editDelete?.length) {
    blocks.push(p("Edit & delete"));
    blocks.push(bullets(...m.editDelete));
  }
  if (m.bulk?.length) {
    blocks.push(p("Bulk operations"));
    blocks.push(bullets(...m.bulk));
  }
  if (m.manageLists?.length) {
    blocks.push(p("Manage option lists (Admin only)"));
    blocks.push(bullets(...m.manageLists));
  }
  if (m.kpis?.length) {
    blocks.push(p("Reports / KPIs visible"));
    blocks.push(bullets(...m.kpis));
  }
  if (m.pitfalls?.length) {
    blocks.push(p("Common pitfalls & troubleshooting"));
    blocks.push(bullets(...m.pitfalls));
  }
  return { id: m.id, title: m.title, blocks };
}

// Cross-cutting sections that appear in BOTH parts ------------------
const loginSection: SopSection = {
  id: "login",
  title: "Logging in & sessions",
  blocks: [
    p("All users access the ERP at the same login screen. Authentication is handled by the platform; there are no separate admin/staff URLs."),
    steps(
      "Open the application URL in any modern browser (Chrome, Edge, Safari).",
      "Enter your registered email and password on the Login screen.",
      "Click Sign in. If the credentials are valid, you land on the main dashboard.",
      "Your session persists across browser restarts until you log out from the topbar.",
    ),
    info("First-ever signup on a fresh deployment is automatically promoted to Admin. Every subsequent signup defaults to Staff and must be promoted by an Admin from Admin → Users."),
    warn("Do not share login credentials. Each user must have their own account so that audit fields (created_by, updated_at) attribute changes correctly."),
  ],
};

const navigationSection: SopSection = {
  id: "navigation",
  title: "Navigation & layout",
  blocks: [
    p("The screen has three persistent regions:"),
    bullets(
      "Sidebar (left) — branded header, list of Modules, and (for Admins) the Admin group with Schema, Master Data, Users.",
      "Topbar — page title, user menu, dark-mode toggle.",
      "Breadcrumb bar — current route trail; click any segment to go back.",
    ),
    p("Resize the sidebar by dragging its right edge; double-click the edge to reset to default width. Collapse it to icon-only via the topbar toggle."),
    tip("The active module is highlighted with a left accent bar. Hover over a collapsed icon to see its tooltip."),
  ],
};

const entryDialogSection: SopSection = {
  id: "entry-dialog",
  title: "Add / Edit Entry dialog",
  blocks: [
    p("Every transactional module uses the same Add Entry dialog. Edit reuses the same dialog pre-filled with the row being edited."),
    steps(
      "Click the Add Entry button at the top-right of any module table.",
      "Fill in the fields in order — required fields are marked with a red asterisk.",
      "For dropdown fields (design, color, weaver, etc.) start typing to search; if your value is missing and you are an Admin, click the inline Manage button on that field to add it without leaving the form.",
      "Click Save. The dialog closes and the new row appears at the top of the table.",
      "To edit, click the pencil icon on a row. The same dialog opens with the row's values; change what you need and Save.",
    ),
    warn("Required fields enforce their type — numbers must be numeric, dates must be valid. The dialog will block save and highlight the offending field in red."),
    info("All monetary values are stored in paise (integer) and displayed in rupees. Timestamps are in IST (Asia/Kolkata)."),
  ],
};

const deleteSection: SopSection = {
  id: "delete",
  title: "Delete with confirm",
  blocks: [
    p("Delete is destructive and removes the row from the database. Both Admin and Staff can delete rows in modules they have access to, but a confirmation dialog always appears first."),
    steps(
      "Click the trash icon on the row.",
      "Read the confirmation message — it shows what will be deleted.",
      "Click Confirm to delete, or Cancel to back out.",
    ),
    warn("Deletions cannot be undone from the UI. If a critical record is deleted by mistake, an Admin must restore it via the platform's backend tools."),
  ],
};

const tablesSection: SopSection = {
  id: "tables",
  title: "Table controls — sort, filter, columns, pagination",
  blocks: [
    p("All module tables share the same controls:"),
    bullets(
      "Sort — click any column header to sort ascending; click again for descending; a third click clears sort.",
      "Filter — type into the small input under each column header to filter rows by that column.",
      "Column visibility — click the Columns button at the top-right to hide or show columns. Your choice persists in this browser.",
      "Pagination — 25 rows per page by default. Use the page selector at the bottom to navigate.",
      "Row index (#) — the first column shows the row's original number. On the Raw Yarn Stock table it can be sorted and filtered (single number or a 'min-max' range like 3-10).",
    ),
    tip("Use Ctrl+F (Cmd+F on Mac) in your browser as a quick text search across the visible page if you don't want to type into the column filter."),
  ],
};

const bulkSection: SopSection = {
  id: "bulk-dialogs",
  title: "Bulk add dialogs (Dying & Sizing)",
  blocks: [
    p("Dying and Sizing each have In-House and Outsource bulk dialogs to add many rows at once."),
    steps(
      "Open the module (Dying or Sizing).",
      "Click the Bulk Add button — choose In-House or Outsource.",
      "Pick the design, color, and date that apply to all rows in this batch.",
      "Add line items in the table inside the dialog (use Tab to move between cells; Enter to add a new line).",
      "Review the totals at the bottom of the dialog.",
      "Click Save All. Every line is inserted in a single transaction; if one fails, the whole batch is rolled back and an error toast is shown.",
    ),
    warn("Do not close the browser tab while a bulk save is in progress. Wait for the success toast."),
  ],
};

const manageListsSection: SopSection = {
  id: "manage-lists",
  title: "Manage option lists",
  blocks: [
    p("Dropdown fields (Design, Color, Dyeing Unit, Sizing Unit, Weaver, etc.) are backed by master lists. Admins can edit these lists in two places:"),
    bullets(
      "Inline — from inside any Add Entry dialog, click the Manage button next to a dropdown to open a small dialog that lets you add, rename, or remove options without leaving the form.",
      "Centralised — go to Admin → Master Data to edit all option lists in one place.",
    ),
    info("Changes to option lists apply immediately to every form. Existing rows that referenced a renamed option follow the rename; deleting an option that is in use is blocked."),
  ],
};

const darkSection: SopSection = {
  id: "dark-mode",
  title: "Dark mode",
  blocks: [
    p("Toggle dark mode from the icon in the topbar (sun/moon). Your preference persists in this browser."),
    bullets(
      "All tables, dashboards, dialogs, and KPI cards have dark variants tuned for legibility.",
      "If a chart or chip looks dim, refresh the page — the theme variables are re-read on mount.",
    ),
  ],
};

const exportSection: SopSection = {
  id: "export-share",
  title: "Export & share",
  blocks: [
    p("Where available, an Export / Share button at the top of a module opens a dialog with download and share options. The Weaver Pay module is the canonical example."),
    bullets(
      "CSV — downloads the visible rows (after filters) as a comma-separated file.",
      "Print — opens the browser print dialog with a print-friendly stylesheet.",
      "WhatsApp / share link — copies a summary to clipboard for pasting into a chat.",
    ),
    tip("Filter and sort the table the way you want it before clicking Export — the export honours your current view."),
  ],
};

// Module catalog (admin & staff differ only in admin-only capabilities)
const modules: ModuleSpec[] = [
  {
    id: "mod-dash",
    title: "Dashboard (dash)",
    purpose: "Owner dashboard with headline KPIs, pipeline charts, weaver-pay totals, and stage breakdowns.",
    whoCanUse: {
      admin: "Full read access. Can drill into any module from KPI tiles.",
      staff: "Read-only. Can view all tiles and charts but cannot edit data from here.",
    },
    workflow: [
      "Open Dashboard from the sidebar.",
      "Scan the top KPI tiles: orders, production, dispatch, pending, dues, etc.",
      "Below the KPIs, review the Pipeline panel and the Weaver Pay paid-vs-balance chart.",
      "Hover any chart for tooltips with exact numbers.",
      "Click an arrow on a tile (where shown) to jump into the underlying module filtered to that slice.",
    ],
    kpis: [
      "Headline counters with CountUp animation (orders, units in flight, due amount).",
      "SLA percentage rings for on-time delivery.",
      "Weaver Pay outstanding versus paid by month.",
      "Stage-wise breakdown by weaver and by design.",
    ],
    pitfalls: [
      "If a KPI looks stale, click the page refresh — the dashboard caches results for a short window.",
      "Empty charts mean no data in the selected period, not a failure. Check filters.",
    ],
  },
  {
    id: "mod-pipe",
    title: "Pipeline (pipe)",
    purpose: "Live production-pipeline view showing what is at which stage with quantities and weavers.",
    whoCanUse: {
      admin: "Full read; can navigate into any underlying module to edit.",
      staff: "Read-only.",
    },
    workflow: [
      "Open Pipeline from the sidebar.",
      "Read the stage columns left-to-right (intake → dying → sizing → weaving → finished).",
      "Each card shows design, color, weaver, quantity, and stage entry time.",
      "Click a card to open the underlying record in its module for editing.",
    ],
    pitfalls: [
      "If a card shows '0 pcs', the row exists but quantity is unset in the source module — open and complete it.",
    ],
  },
  {
    id: "mod-yarn",
    title: "Raw Yarn Stock (yarn)",
    purpose: "Master register of incoming raw yarn lots with row-index sort/filter for fast lookup.",
    whoCanUse: {
      admin: "Add, edit, delete, manage option lists, and bulk import.",
      staff: "Add and edit own entries; delete with confirm.",
    },
    workflow: [
      "Open Raw Yarn Stock.",
      "Use the # column to sort or filter by row number (single number, e.g. 42, or a range, e.g. 3-10).",
      "Click Add Entry to record a new yarn lot.",
      "Fill pakkal type, count, supplier, quantity (Kettu), date received.",
      "Save. The row appears at the top of the table and gets a new row index.",
    ],
    addEntry: {
      fields: [
        ["Date received", "Yes", "Defaults to today; change if back-dating."],
        ["Pakkal type", "Yes", "Searchable dropdown; Admin can add new types inline."],
        ["Count", "Yes", "Yarn count (e.g. 60s, 80s)."],
        ["Supplier", "Yes", "Searchable dropdown."],
        ["Quantity (Kettu)", "Yes", "Numeric. 1 Kettu = 60 Kali."],
        ["Notes", "No", "Free text for lot ID or quality remarks."],
      ],
    },
    pitfalls: [
      "Always enter quantity in Kettu, not Kali. The system will not auto-convert.",
      "If a pakkal type / supplier is missing, an Admin must add it from Manage or Master Data.",
    ],
  },
  {
    id: "mod-dye",
    title: "Dying (dye)",
    purpose: "Track in-house dying daily ledger and outsourced dying jobs; manage dyeing units; view stock and KPIs.",
    whoCanUse: {
      admin: "All actions including managing dyeing units and bulk add.",
      staff: "Add and edit dying entries; bulk add allowed; cannot delete dyeing units.",
    },
    workflow: [
      "Open Dying.",
      "Review the KPI board at the top (in-house vs outsource, today's intake/dispatch, pending).",
      "Use the Available Stock panel to see what raw material is in hand before allocating to a job.",
      "Add a single entry via Add Entry, or use the Bulk dialog for a batch.",
      "For outsourced jobs, switch to the Outsource tab and use the Outsource bulk dialog.",
    ],
    bulk: [
      "In-House Bulk — pick date, design, color; add line items per weaver/quantity; Save All.",
      "Outsource Bulk — pick date, dyeing unit, design; add line items with quantity and expected return; Save All.",
    ],
    manageLists: [
      "Dyeing Units — Admin → Master Data → Dyeing Units, or click Manage Dyeing Units inside the module.",
      "Designs and Colors — managed centrally in Master Data.",
    ],
    kpis: [
      "Today's intake and dispatch quantities.",
      "Pending jobs per dyeing unit.",
      "Outsource summary by unit and by stage.",
    ],
    pitfalls: [
      "Outsourced jobs must have an expected return date to appear on the pending tile.",
      "If a dyeing unit is renamed, existing jobs follow the rename automatically.",
    ],
  },
  {
    id: "mod-size",
    title: "Sizing (size)",
    purpose: "Track in-house sizing daily ledger and outsourced sizing; review colors per design.",
    whoCanUse: {
      admin: "All actions; manage sizing colors card; bulk add.",
      staff: "Add, edit, bulk add; cannot reconfigure colors card.",
    },
    workflow: [
      "Open Sizing.",
      "Use the Colors card to confirm the colour palette for the design you are about to size.",
      "Add a single entry via Add Entry, or open the In-House Sizing Bulk dialog for a batch.",
      "Switch to Outsource for outsourced sizing; use the Outsource Sizing Bulk dialog the same way.",
    ],
    bulk: [
      "In-House Sizing Bulk — pick date, design, weaver; add line items per colour and quantity.",
      "Outsource Sizing Bulk — pick date, sizing unit, design; add line items per colour and quantity.",
    ],
    kpis: [
      "Today's sized quantity (in-house and outsourced).",
      "Pending per sizing unit.",
      "Outsource summary by unit.",
    ],
    pitfalls: [
      "If a colour is missing from a design, add it via the Colors card or Master Data before saving the entry.",
    ],
  },
  {
    id: "mod-wp",
    title: "Weaver Pay (wp)",
    purpose: "Record weaver payments and view paid versus balance by weaver and by date.",
    whoCanUse: {
      admin: "All actions including export/share and reconciling negative balances.",
      staff: "Add and edit pay entries; cannot delete settled rows.",
    },
    workflow: [
      "Open Weaver Pay.",
      "Filter by weaver to see their balance and history.",
      "Click Add Entry to record a payment: weaver, date, amount, mode (UPI/cash/cheque), reference.",
      "Use Export & Share to email or message a statement.",
    ],
    addEntry: {
      fields: [
        ["Date", "Yes", "Defaults to today."],
        ["Weaver", "Yes", "Searchable dropdown."],
        ["Amount (₹)", "Yes", "Numeric, in rupees. Stored as paise internally."],
        ["Mode", "Yes", "UPI / Cash / Cheque / Bank Transfer."],
        ["Reference", "No", "UTR / cheque number / note."],
      ],
    },
    kpis: [
      "Outstanding per weaver.",
      "Paid versus balance bar chart by month.",
    ],
    pitfalls: [
      "Negative balance means overpayment — reconcile with the weaver before recording the next pay.",
    ],
  },
  {
    id: "mod-pakkal",
    title: "Pakkal Stock (pakkal)",
    purpose: "Track pakkal (warp) stock movement: in, out, and balance per design.",
    whoCanUse: {
      admin: "All actions.",
      staff: "Add and edit movements.",
    },
    workflow: [
      "Open Pakkal.",
      "Add Entry to record an in or out movement: date, design, weaver, quantity, direction.",
      "Filter by weaver or design to compute the current balance.",
    ],
    pitfalls: [
      "Always pick the correct direction (In / Out). Reversing it produces a negative balance.",
    ],
  },
  {
    id: "mod-pf",
    title: "Production / Finished (pf)",
    purpose: "Record finished sarees coming off the loom: design, colour, weaver, quantity.",
    whoCanUse: {
      admin: "All actions; can edit Colour Allocation.",
      staff: "Add and edit production entries.",
    },
    workflow: [
      "Open Production.",
      "Click Add Entry to log finished pieces: date, weaver, design, colour, quantity.",
      "Use the Colour Allocation editor (Admin) to set how a multi-colour design is split.",
    ],
    pitfalls: [
      "Quantities here roll up into Inventory automatically — do not also enter the same pieces into Inventory.",
    ],
  },
  {
    id: "mod-ord",
    title: "Orders (ord)",
    purpose: "Customer orders with design, colour, quantity, due date, and fulfilment status.",
    whoCanUse: {
      admin: "All actions including marking orders fulfilled or cancelled.",
      staff: "Create and edit orders; cannot cancel.",
    },
    workflow: [
      "Open Orders.",
      "Add Entry for a new order: customer, design, colour, quantity, due date.",
      "Use the status column to track open / in production / dispatched / fulfilled.",
    ],
    pitfalls: [
      "Always set a due date — open orders without a due date do not appear on the SLA ring on the Dashboard.",
    ],
  },
  {
    id: "mod-inv",
    title: "Inventory (inv)",
    purpose: "Finished-goods inventory with stock by design, colour, and weaver; supports Inventory Dashboard.",
    whoCanUse: {
      admin: "All actions including stock adjustments.",
      staff: "View; create adjustments require Admin confirmation.",
    },
    workflow: [
      "Open Inventory.",
      "Review the Inventory Dashboard cards — stock by design and by weaver.",
      "Click Add Entry for an adjustment (damage, theft, returned) with a reason.",
    ],
    pitfalls: [
      "Inventory totals are derived from Production minus Dispatch. Manual adjustments should be rare and always carry a reason.",
    ],
  },
];

// Staff part --------------------------------------------------------
const staff: SopPart = {
  id: "staff",
  title: "Staff SOP",
  intro: "This part is for floor staff and operators. It covers everything a Staff user can do day-to-day.",
  sections: [
    loginSection,
    navigationSection,
    entryDialogSection,
    tablesSection,
    bulkSection,
    deleteSection,
    darkSection,
    exportSection,
    ...modules.map(moduleSection),
    {
      id: "staff-escalation",
      title: "When to escalate to an Admin",
      blocks: [
        bullets(
          "Missing option in a dropdown (design, colour, weaver, dyeing unit) — ask an Admin to add it.",
          "Cannot delete a row — ask an Admin; some deletes are role-gated.",
          "Login locked out — ask an Admin to reset.",
          "A KPI looks wildly wrong — note the time and screen, then ping an Admin.",
        ),
      ],
    },
  ],
};

// Admin part --------------------------------------------------------
const usersAdminSection: SopSection = {
  id: "admin-users",
  title: "User & role management",
  blocks: [
    p("Admins manage who can sign in and what role each user has."),
    steps(
      "Open Admin → Users from the sidebar.",
      "The top tiles show how many Admins and Staff exist.",
      "Find the user in the table; use the column filter on email/name to narrow.",
      "Use the Role dropdown to switch a user between Admin and Staff. Changes apply immediately.",
      "Use the Remove button to revoke a user's role. Confirm in the dialog.",
    ),
    info("First signup on a fresh deployment becomes an Admin automatically. After that, every new signup is Staff until an Admin promotes them."),
    warn("Keep at least two Admins at all times so that you do not lock yourself out. Promote a trusted staff member before demoting the only remaining Admin."),
  ],
};

const masterDataAdminSection: SopSection = {
  id: "admin-master-data",
  title: "Master Data",
  blocks: [
    p("Master Data is the central editor for every dropdown / option list used across the app."),
    steps(
      "Open Admin → Master Data.",
      "Pick a list from the left (Designs, Colours, Weavers, Dyeing Units, Sizing Units, Pakkal Types, Suppliers, etc.).",
      "Add a new option with the + button at the top.",
      "Rename by clicking the option text and editing in place.",
      "Delete with the trash icon; the system blocks deletion if the option is in use anywhere.",
    ),
    info("Renames propagate to every existing row that referenced the option — no re-entry needed."),
    tip("If you cannot delete a value because it is in use, use Find Usages to see where; reassign those rows first, then delete."),
  ],
};

const schemaAdminSection: SopSection = {
  id: "admin-schema",
  title: "Schema (modules & columns)",
  blocks: [
    p("Schema controls which modules appear in the sidebar and what columns each module's table shows."),
    steps(
      "Open Admin → Schema.",
      "Each row is a Module — name, slug, icon, sort order, hidden flag.",
      "Toggle Hidden to remove a module from the sidebar without losing its data.",
      "Click a module to open its Column editor: order, label, type, default visibility.",
      "Save changes; users see the new layout on next page load.",
    ),
    warn("Changing a column's type (e.g. text → number) does not migrate existing values. Only do this on a fresh module, or after exporting/cleaning the data."),
  ],
};

const admin: SopPart = {
  id: "admin",
  title: "Admin SOP",
  intro: "This part is for Admins. It includes everything in the Staff SOP plus the Admin-only surfaces and elevated capabilities inside each module.",
  sections: [
    usersAdminSection,
    masterDataAdminSection,
    schemaAdminSection,
    {
      id: "admin-backup",
      title: "Backup & restore",
      blocks: [
        p("The platform performs automatic point-in-time backups. Admin restore is performed from the Lovable Cloud console."),
        steps(
          "Identify the timestamp you want to restore to (use the audit fields on the affected row).",
          "Open Lovable Cloud from the Connectors panel.",
          "Choose Restore → pick the timestamp.",
          "Confirm. The database is restored to the chosen point; the app continues to work without code changes.",
        ),
        warn("Restore replaces the current data. Coordinate with all users before restoring; in-flight changes after the timestamp are lost."),
      ],
    },
    {
      id: "admin-dark-mode",
      title: "Theming & dark mode rollout",
      blocks: [
        p("Dark mode is on a per-user toggle and persists in the user's browser. Admins do not need to enable it globally."),
        bullets(
          "If a user reports unreadable text in dark mode, ask them to refresh once; the theme variables re-bind on mount.",
          "Custom colours added via Master Data are stored as hex and render in both themes.",
        ),
      ],
    },
    {
      id: "admin-module-deep",
      title: "Admin-only capabilities inside each module",
      blocks: [
        table(
          ["Module", "Admin-only capability"],
          [
            ["Dashboard", "None (read-only for everyone)."],
            ["Pipeline", "None."],
            ["Raw Yarn Stock", "Add/rename pakkal types and suppliers inline."],
            ["Dying", "Add/rename dyeing units; reconcile outsource discrepancies."],
            ["Sizing", "Add/rename sizing units and design colour palette."],
            ["Weaver Pay", "Delete settled rows; reconcile negatives."],
            ["Pakkal", "Delete movements."],
            ["Production", "Edit Colour Allocation; delete entries."],
            ["Orders", "Cancel and fulfil orders."],
            ["Inventory", "Stock adjustments without dual confirm."],
          ],
        ),
      ],
    },
    {
      id: "admin-security",
      title: "Security checklist",
      blocks: [
        bullets(
          "Review Admin → Users monthly; revoke staff who have left.",
          "Never share login credentials.",
          "Ensure at least two Admins exist at all times.",
          "Rotate any shared device passwords quarterly.",
          "If you suspect a credential leak, demote the affected user, reset their password, and review recent rows for unexpected creators.",
        ),
      ],
    },
  ],
};

// Appendix ----------------------------------------------------------
const appendix: SopPart = {
  id: "appendix",
  title: "Appendix",
  sections: [
    {
      id: "glossary",
      title: "Glossary",
      blocks: [
        table(
          ["Term", "Meaning"],
          [
            ["Kettu", "Unit for raw yarn. 1 Kettu = 60 Kali. Always enter quantities in Kettu."],
            ["Kali", "Sub-unit of Kettu. 60 Kali = 1 Kettu. Not entered directly."],
            ["Pakkal", "Warp stock held by a weaver before sizing/weaving."],
            ["In-House", "Work performed at our own facility."],
            ["Outsource", "Work sent to an external dyeing or sizing unit."],
            ["Weaver Pay (WP)", "Cumulative payments and dues per weaver."],
            ["Paise", "Storage unit for money. 100 paise = ₹1. Display is in rupees."],
            ["IST", "Indian Standard Time (UTC +5:30). All timestamps are stored and displayed in IST."],
          ],
        ),
      ],
    },
    {
      id: "shortcuts",
      title: "Keyboard shortcuts",
      blocks: [
        table(
          ["Shortcut", "Action"],
          [
            ["Ctrl/Cmd + F", "Browser search across visible page."],
            ["Tab / Shift+Tab", "Move between fields in any dialog."],
            ["Enter (in bulk dialogs)", "Add a new line item."],
            ["Esc", "Close any open dialog."],
            ["Ctrl/Cmd + click on a sidebar link", "Open the module in a new tab."],
          ],
        ),
      ],
    },
    {
      id: "trouble",
      title: "Troubleshooting matrix",
      blocks: [
        table(
          ["Symptom", "Likely cause", "Fix"],
          [
            ["Dropdown is empty", "Master list not seeded", "Admin adds options via Master Data or inline Manage."],
            ["Save button disabled", "A required field is empty or invalid", "Look for the red-highlighted field; fix and retry."],
            ["Cannot delete a row", "Role-gated delete", "Ask an Admin to perform the delete."],
            ["Dashboard tiles look stale", "Cached query", "Refresh the page."],
            ["Dark mode text unreadable", "Theme variables not bound", "Refresh once; if persists, report to Admin."],
            ["Login loops", "Stale session token", "Log out from the topbar; log back in."],
          ],
        ),
      ],
    },
  ],
};

export const SOP: SopDoc = {
  title: "Shanthi ERP — Standard Operating Procedure",
  version: "1.0",
  updated: new Date().toISOString().slice(0, 10),
  parts: [staff, admin, appendix],
};
