-- DOREEN TECH learning platform schema for Supabase.
-- Run in the Supabase SQL Editor before connecting the static app.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  role text not null default 'learner' check (role in ('learner', 'manager')),
  created_at timestamptz not null default now()
);

create table if not exists public.courses (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text not null unique,
  description text not null default '',
  category text not null default 'Technology',
  level text not null default 'Beginner' check (level in ('Beginner', 'Intermediate', 'Advanced', 'All levels')),
  duration_minutes integer not null default 30 check (duration_minutes > 0),
  is_published boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.lessons (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  title text not null,
  content text not null default '',
  position integer not null check (position > 0),
  created_at timestamptz not null default now(),
  unique (course_id, position)
);

create table if not exists public.progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  completed_at timestamptz not null default now(),
  primary key (user_id, lesson_id)
);

create index if not exists lessons_course_position_idx on public.lessons (course_id, position);
create index if not exists progress_user_idx on public.progress (user_id);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

create or replace function public.is_course_manager()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'manager'
  );
$$;

revoke all on function public.is_course_manager() from public;
grant execute on function public.is_course_manager() to authenticated;

alter table public.profiles enable row level security;
alter table public.courses enable row level security;
alter table public.lessons enable row level security;
alter table public.progress enable row level security;

drop policy if exists "Users can read their own profile" on public.profiles;
create policy "Users can read their own profile" on public.profiles
for select to authenticated using (id = (select auth.uid()));

-- Profile roles are intentionally not updateable by browser clients.

drop policy if exists "Published courses are readable" on public.courses;
create policy "Published courses are readable" on public.courses
for select to anon, authenticated using (is_published or (select public.is_course_manager()));
drop policy if exists "Managers can create courses" on public.courses;
create policy "Managers can create courses" on public.courses
for insert to authenticated with check ((select public.is_course_manager()));
drop policy if exists "Managers can update courses" on public.courses;
create policy "Managers can update courses" on public.courses
for update to authenticated using ((select public.is_course_manager())) with check ((select public.is_course_manager()));
drop policy if exists "Managers can delete courses" on public.courses;
create policy "Managers can delete courses" on public.courses
for delete to authenticated using ((select public.is_course_manager()));

drop policy if exists "Lessons for visible courses are readable" on public.lessons;
create policy "Lessons for visible courses are readable" on public.lessons
for select to anon, authenticated using (
  (select public.is_course_manager()) or exists (
    select 1 from public.courses c where c.id = course_id and c.is_published
  )
);
drop policy if exists "Managers can create lessons" on public.lessons;
create policy "Managers can create lessons" on public.lessons
for insert to authenticated with check ((select public.is_course_manager()));
drop policy if exists "Managers can update lessons" on public.lessons;
create policy "Managers can update lessons" on public.lessons
for update to authenticated using ((select public.is_course_manager())) with check ((select public.is_course_manager()));
drop policy if exists "Managers can delete lessons" on public.lessons;
create policy "Managers can delete lessons" on public.lessons
for delete to authenticated using ((select public.is_course_manager()));

drop policy if exists "Users can read their own progress" on public.progress;
create policy "Users can read their own progress" on public.progress
for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "Users can create their own progress" on public.progress;
create policy "Users can create their own progress" on public.progress
for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "Users can update their own progress" on public.progress;
create policy "Users can update their own progress" on public.progress
for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "Users can delete their own progress" on public.progress;
create policy "Users can delete their own progress" on public.progress
for delete to authenticated using (user_id = (select auth.uid()));

grant usage on schema public to anon, authenticated;
grant select on public.courses, public.lessons to anon, authenticated;
grant insert, update, delete on public.courses, public.lessons to authenticated;
grant select on public.profiles to authenticated;
grant select, insert, update, delete on public.progress to authenticated;

-- Three editable starter courses. Lesson text is intentionally concise sample material.
insert into public.courses (id, title, slug, description, category, level, duration_minutes, is_published)
values
  ('00000000-0000-4000-8000-000000000001', 'HTML & CSS: Your First Web Page', 'html-css-first-web-page', 'Learn the building blocks of the web and create a clean, responsive first page.', 'Web development', 'Beginner', 35, true),
  ('00000000-0000-4000-8000-000000000002', 'JavaScript Foundations', 'javascript-foundations', 'Understand variables, decisions, and functions through approachable coding examples.', 'Programming', 'Beginner', 45, true),
  ('00000000-0000-4000-8000-000000000003', 'Git & GitHub Essentials', 'git-github-essentials', 'Learn the everyday workflow for tracking code changes and sharing projects.', 'Developer tools', 'Beginner', 30, true)
on conflict (id) do nothing;

insert into public.lessons (id, course_id, title, content, position)
values
  ('10000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001', 'How a web page is put together', 'A web page starts with HTML, which gives content its structure. CSS describes how that content looks. The browser reads both files and combines them into the page you see.\n\nStart by thinking about the content first: a heading, a paragraph, and a link. Then add CSS to choose spacing, colors, and type.', 1),
  ('10000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000001', 'Write meaningful HTML', 'HTML elements describe what content means. Use a heading for a page title, paragraphs for supporting text, and links for navigation. Semantic elements make pages easier to understand for people and assistive technology.\n\nTry to use one clear main heading, then organize sections with smaller headings.', 2),
  ('10000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000001', 'Style with CSS', 'CSS rules select elements and set their appearance. A rule has a selector and declarations, such as a color or margin.\n\nKeep styles readable: use consistent spacing, strong contrast, and layouts that adapt to smaller screens.', 3),
  ('10000000-0000-4000-8000-000000000004', '00000000-0000-4000-8000-000000000002', 'Values and variables', 'JavaScript lets you describe behavior. A variable gives a value a useful name. Use const when the binding will not be reassigned, and let when it will.\n\nExample: const learner = "Doreen"; creates a string value. Naming values clearly makes code easier to revisit.', 1),
  ('10000000-0000-4000-8000-000000000005', '00000000-0000-4000-8000-000000000002', 'Make decisions with conditions', 'An if statement runs code only when its condition is true. An else branch handles the alternative.\n\nFor example, a course page can check whether a learner is signed in before offering to save progress. Conditions help a program respond to different situations.', 2),
  ('10000000-0000-4000-8000-000000000006', '00000000-0000-4000-8000-000000000002', 'Reusable functions', 'A function groups a useful set of steps under a name. Call the function when you need those steps. Parameters let callers provide different input each time.\n\nSmall functions are easier to test and combine than one long block of code.', 3),
  ('10000000-0000-4000-8000-000000000007', '00000000-0000-4000-8000-000000000003', 'Why version control?', 'Version control records how project files change over time. Git lets you save checkpoints, compare edits, and return to an earlier version when needed.\n\nA repository is the project history and files together. Keep each change focused so the history explains how your work evolved.', 1),
  ('10000000-0000-4000-8000-000000000008', '00000000-0000-4000-8000-000000000003', 'Save a change with Git', 'A typical Git workflow is: inspect your changes, stage the files you intend to include, then commit with a short message describing the change.\n\nCommits are local checkpoints. Review the staged diff before committing so you know exactly what will be saved.', 2),
  ('10000000-0000-4000-8000-000000000009', '00000000-0000-4000-8000-000000000003', 'Share with GitHub', 'GitHub hosts Git repositories so people can collaborate. Push sends your local commits to the remote repository. A pull request is a place to discuss a proposed change before it is merged.\n\nUse clear branch names and explain the purpose of each pull request.', 3)
on conflict (id) do nothing;
