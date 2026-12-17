// Canonical option_list UUIDs. Single source of truth used by the
// Master Data admin page and the inline "manage list" buttons in entry forms.

export const OPTION_LISTS = {
  colours: "3e9778f1-a658-49c4-930d-74024c1e7d53",
  staff: "b1111111-0000-4000-8000-000000000001",
  remarksDye: "a1b2c3d4-0001-4000-8000-000000000001",
  remarksSizing: "a1b2c3d4-0002-4000-8000-000000000002",
  dyeProcess: "d1111111-0000-4000-8000-000000000011",
  dyeMain: "d1111111-0000-4000-8000-000000000010",
  outType: "0ee1bd43-714a-46e0-aa01-23cd53b18b0d",
  outsourceVendors: "b1111111-0000-4000-8000-000000000002",
  mills: "2aa8a486-6ff5-4776-aa95-ed1ecb807403",
  designs: "11111111-aaaa-4000-8000-000000000001",
  weavers: "11111111-aaaa-4000-8000-000000000003",
  yarnSub: "11111111-aaaa-4000-8000-000000000002",
  pakkalNames: "c1111111-0000-4000-8000-000000000002",
  sareeMetres: "e2222222-0000-4000-8000-000000000020",
} as const;

export const OPTION_LIST_TITLES: Record<string, string> = {
  [OPTION_LISTS.colours]: "Colours",
  [OPTION_LISTS.staff]: "Staff",
  [OPTION_LISTS.remarksDye]: "Dyeing Remarks",
  [OPTION_LISTS.remarksSizing]: "Sizing Remarks",
  [OPTION_LISTS.dyeProcess]: "Process",
  [OPTION_LISTS.dyeMain]: "Dye Main Category",
  [OPTION_LISTS.outType]: "Out Type",
  [OPTION_LISTS.outsourceVendors]: "Outsource Vendors",
  [OPTION_LISTS.mills]: "Mills",
  [OPTION_LISTS.designs]: "Designs",
  [OPTION_LISTS.weavers]: "Weavers",
  [OPTION_LISTS.yarnSub]: "Yarn Sub-Category",
  [OPTION_LISTS.pakkalNames]: "Pakkal Names",
  [OPTION_LISTS.sareeMetres]: "Saree Metres",
};
