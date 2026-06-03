# CricMawa Quiz

Official cricket quiz platform by **CricMawa** — a sports social media page dedicated to cricket fans.

## About

CricMawa Quiz is a timed, competitive quiz app where cricket fans can test their knowledge, compete on leaderboards, and track their performance. Quizzes are curated and managed by the CricMawa team.

## Features

- **Timed Exam UI** — professional sidebar navigation, free question jumping, live timer
- **One-time Play** — each quiz can only be played once per user (fair competition)
- **Leaderboards** — weekly and all-time rankings, plus per-quiz boards
- **Admin Panel** — add quizzes manually or via JSON import
- **Dark / Light Mode** — theme toggle with persistence
- **Auth** — sign in via Clerk to save scores and appear on leaderboards

## Tech Stack

- React 18 + TypeScript + Vite
- Tailwind CSS + Shadcn/ui
- Clerk (authentication)
- Supabase (database & leaderboards)
- Recharts (dashboard charts)

## Follow CricMawa

| Platform | Link |
|---|---|
| Instagram | [instagram.com/cricmawa_](https://www.instagram.com/cricmawa_/) |
| Twitter / X | [x.com/cricmawa](https://x.com/cricmawa?lang=en) |
| Linktree | [linktr.ee/cricmawa1](https://linktr.ee/cricmawa1) |

## Development Setup

1. Clone the repo
2. Install dependencies:
   ```bash
   npm install
   ```
3. Create `.env` with your keys:
   ```
   VITE_CLERK_PUBLISHABLE_KEY=
   VITE_SUPABASE_URL=
   VITE_SUPABASE_ANON_KEY=
   VITE_ADMIN_USER_IDS=
   ```
4. Run Supabase SQL setup (see below)
5. Start dev server:
   ```bash
   npm run dev
   ```

## Supabase Setup

Run in Supabase SQL Editor:

```sql
create table quizzes (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  image text,
  category text not null,
  created_by text not null,
  created_at timestamptz default now()
);

create table quiz_questions (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references quizzes(id) on delete cascade,
  question text not null,
  options text[] not null,
  correct_answer text not null
);

create table quiz_scores (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  user_name text not null,
  quiz_id uuid not null,
  quiz_title text not null,
  score int not null,
  total_questions int not null,
  percentage int not null,
  time_taken int null,
  is_admin boolean not null default false,
  created_at timestamptz default now()
);

create index on quiz_scores (percentage desc, created_at asc);
create index on quiz_scores (quiz_id, percentage desc);
create index on quiz_scores (is_admin, percentage desc);
create index on quiz_scores (created_at desc);
create index on quiz_scores (user_id);

alter table quizzes enable row level security;
alter table quiz_questions enable row level security;
alter table quiz_scores enable row level security;

create policy "public read quizzes" on quizzes for select using (true);
create policy "public read questions" on quiz_questions for select using (true);
create policy "public read scores" on quiz_scores for select using (true);
create policy "anon insert scores" on quiz_scores for insert with check (true);
create policy "delete own scores" on quiz_scores for delete using (true);
create policy "anon insert quizzes" on quizzes for insert with check (true);
create policy "anon insert questions" on quiz_questions for insert with check (true);
create policy "anon delete quizzes" on quizzes for delete using (true);
```
