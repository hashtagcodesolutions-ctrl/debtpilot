# v1.4.1 · Calm Finance

- Adapted the supplied Stitch reference into an evergreen, light, mobile-first workspace.
- Reorganized the overview, active and settled loans, activity, and forecast. Retained existing entry sheets, scenario controls, and settings.
- No changes to the ledger, forecast engine, demo isolation, authentication policy, or Supabase.

# v1.4.0 · Glass workspace

- Reworked the four tabs with a purple glass shell, module accents, desktop sidebar and mobile navigation.
- Added a debt progress ring, prioritized cash figures and restyled sheets and charts.
- No change to repayment calculations, login settings, demo scenarios, or database records.

# v1.3.1 · Sign-in paused for demo

- Five fictional scenarios show mixed loans, a shortfall, delayed project income, settled loans and no upcoming salary. Demo edits reset on refresh; no account data is read or written.
- Restore sign-in by setting `DEBTPILOT_DEMO_MODE` to `"false"` in the Netlify production context and redeploying. Supabase settings and records remain separate.

# v1.3.0 · Mobile usability

- Phone-sized settings and entry sheets with independently scrolling fields, a visible close button and persistent Save.
- Home and Activity shortcuts to record an expense, income or loan payment.
- Sensitive backup and reset actions separated under Backups and workspace.
- Visible sign-in progress, duplicate-submit protection and workspace loading feedback.
- No changes to the ledger schema, owner access policy, saved records or finance calculations.
