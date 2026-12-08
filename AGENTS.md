# MEG Freight — notes for coding assistants

- Local dev project (VS Code). Run `npm run dev` (port 8080), and `npm run check` before finishing a change.
- Business rules live in `src/lib/meg/logic.ts` (pure, unit-tested). Data access and permissions are in
  `src/lib/meg/api.ts`: every staff function must call `requireCap(...)` and write `audit(...)`.
- Customer data is always scoped by the verified `context.userId`, never a client-supplied id.
- Schema changes = a new numbered file in `migrations/` (never edit applied ones).
- Don't hand-edit `src/routeTree.gen.ts`. Keep `.grok/`, `server/`, `scripts/grok-*`, `public/__grok/` unless
  deliberately removing Grok platform support.
- Product requirements: `docs/MEG Digital Platform UserStories.docx`.
