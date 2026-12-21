# Profile pricing synchronization

The website is the only pricing source. Its build generates `dist/pricing.json`;
the live endpoint at https://potomac.solutions/pricing.json resolves today's public
prices, including promotion expiration. The workflow fetches that endpoint twice
an hour (and on manual dispatch), validates the date/schema, and replaces only
the marked section in `profile/README.md`. It commits only on a real change.
No token for the private website repository is needed.

Deploy the website feed before running this workflow. The repository must allow
GitHub Actions to write to main. If the site is closed, unavailable, or returns
invalid/stale JSON, the run fails and leaves the existing profile intact. The
next successful run reconciles it; scheduled runs can be delayed by GitHub.

Do not manually edit the generated pricing block. Update prices through HQ.
For local testing: `node scripts/sync-pricing.mjs /path/to/pricing.json`.
