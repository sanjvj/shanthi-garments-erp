## Goal

Quick Entry (`/quick-entry`) renders the **exact same form** as the in-app entry dialog by embedding `RowFormDialog` in `embedded` mode with a new `publicMode` flag. No behavior duplication, no drift.

## Backend (already shipped)

✅ Migration applied: `qe_get_form_context(_token, _table_id)` returns columns + option lists + supporting rows (PF / WP / INV / PAKKAL / ORD / extra bill options) in one PIN-token-scoped call. Uses existing `qe__check_token` + `can_edit_table` guards.

## Code changes

### 1. `src/components/row-form-dialog.tsx` — add `publicMode` prop

- New optional `publicMode?: boolean` (defaults false).
- When true:
  - Treat `isAdmin` as false (skips the "Edit field layout" button at line 1022).
  - Force `canManage = false` on every select field (hides Manage Options gear icon at line 1878).
- In-app form behavior is unchanged (prop is opt-in).

### 2. `src/routes/quick-entry.tsx` — replace inline `EntryForm`

- Delete the local `FieldInput` + `Column` definitions.
- New `EntryForm` body:
  - One `useQuery` calling `qe_get_form_context(_token, _table_id)`.
  - Renders `<RowFormDialog embedded publicMode mode="add" open ...>` with the returned `columns`, `optsByList`, `pfRows`, `wpRows`, `invRows`, `pakkalRows`, `ordRows`, `extraBillOptions`, plus `moduleSlug` / `tableName`.
  - `onSubmit` calls existing `qe_insert_row` RPC, toasts success, refetches the context, resets local `initial` to `{}` to clear the form.
  - "Change module" + "Sign out" header stays.
- Session-expiry handling: every RPC error matching `/Session expired/i` calls `onExpired` (existing pattern preserved).

### 3. Notes

- `RowFormDialog` calls `useAuth()` unconditionally. On `/quick-entry` it returns `{ role: null }` (no auth context provider error — `useAuth` reads from a hook that handles missing session). The `publicMode` flag overrides the derived `isAdmin` so admin-only UI never renders even if `useAuth` somehow returned a role.
- `embedded` mode (already supported) skips the Dialog shell + footer; the parent owns submit and we wrap it in a card so layout matches what Quick Entry shows today.
- Existing `qe_list_columns` and `qe_list_operators` RPCs stay (login + module picker still use them).

## Out of scope

- No edit/delete from Quick Entry (still add-only).
- No refactor of `RowFormDialog` internals.
- No removal of the now-unused `qe_list_columns` (kept for safety; can prune later).

## Risk

Low. In-app form untouched (single new optional prop, default off). Public form gains 100% of the module-specific behavior because it IS the same component.
