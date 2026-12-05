# v1.3.1 · Sign-in paused for demo

- Five fictional scenarios show mixed loans, a shortfall, delayed project income, settled loans and no upcoming salary. Demo edits reset on refresh; no account data is read or written.
- Restore sign-in by setting `DEBTPILOT_DEMO_MODE` to `"false"` in the Netlify production context and redeploying. Supabase settings and records remain separate.

# v1.3.0 · Mobile usability

- Phone-sized settings and entry sheets with independently scrolling fields, a visible close button and persistent Save.
- Home and Activity shortcuts to record an expense, income or loan payment.
- Sensitive backup and reset actions separated under Backups and workspace.
- Visible sign-in progress, duplicate-submit protection and workspace loading feedback.
- No changes to the ledger schema, owner access policy, saved records or finance calculations.
