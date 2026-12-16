# DOREEN TECH

A free tech and coding course platform. Learners can create accounts, browse courses, and save lesson progress. Course managers can create courses and manage lessons in a private editor.

## Stack

- Static HTML, CSS, and JavaScript (no build step or npm dependencies)
- Supabase Auth and Postgres, with row-level security for learner data and manager-only editing

## Setup

1. Create a Supabase project.
2. In the Supabase SQL Editor, run [`supabase/schema.sql`](supabase/schema.sql). It creates the tables, signup profile trigger, access policies, and three sample courses.
3. Copy the project URL and anon/public key from Supabase Project Settings → API into `config.js`. The anon key is intended for browser use; never put a service-role key in this app.
4. Serve the repository root over HTTP, for example `python3 -m http.server 4173`, then open `http://localhost:4173`. Configure the same URL in Supabase Auth → URL Configuration. For deployed sites, add the production URL to the allowed redirect URLs.
5. Create your account using the app. In the SQL Editor, grant it manager access by replacing the email below and running:

   ```sql
   update public.profiles
   set role = 'manager'
   where id = (select id from auth.users where email = 'you@example.com');
   ```

   Repeat that statement for each trusted team member. New accounts are learners by default; users cannot change their own role.

Email confirmation follows your Supabase Auth settings. If confirmation is enabled, verify the signup email before signing in.

## Features

- Email/password signup, sign-in, session refresh, and sign-out using Supabase Auth
- Browse published courses and lessons without signing in
- Learner accounts with cross-device lesson completion tracking
- My learning page showing courses with saved progress
- Manager-only course and lesson creation, editing, publishing, and deletion
- Database-enforced row-level security for profiles, courses, lessons, and progress

The sample courses in the migration are safe to rerun: they are inserted only when their IDs are not already present. Course content is sample material and can be edited in the manager area.
