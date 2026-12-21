# Personal Workspace Web

A separate GitHub Pages experiment with verified email links, private rich-text pages, editable databases, and a fixed administrator. Supabase handles authentication and Postgres storage. The existing desktop history and data are outside this repository.

## Run locally

Copy **.env.example** to **.env.local**, add the Supabase project URL and publishable key, then run **npm ci** and **npm run dev**.

## Publish

1. Apply **supabase/migrations/202612180002_web_workspace.sql** to the Personal Workspace project.
2. Add the exact Pages root URL to the Supabase Auth redirect allowlist. Keep email confirmation enabled. Configure custom SMTP for recipients outside the Supabase project team.
3. Bind the existing verified administrator's Supabase user ID to the singleton record in **workspace_experiment_private.administrator** as the database owner. Existing account credentials stay with Supabase. Client APIs have no write access to administrator assignments.
4. Set **VITE_SUPABASE_URL** and **VITE_SUPABASE_PUBLISHABLE_KEY** as GitHub repository variables. Select GitHub Actions as the Pages build source. The workflow publishes the app under **/personal-workspace-web/**.
5. Verify email sign-in, a new page and database, and the administrator route using the published site.
