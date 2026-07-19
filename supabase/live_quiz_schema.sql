-- Run this in Supabase SQL editor

-- Admin schedules a live quiz event
create table if not exists live_quiz_events (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references quizzes(id) on delete cascade,
  quiz_title text not null,
  scheduled_at timestamptz not null,
  question_duration_ms int not null default 10000,
  status text not null default 'scheduled', -- scheduled | active | completed
  current_question_index int not null default -1, -- -1 = waiting, 0+ = active question
  question_started_at timestamptz,
  created_by text not null,
  created_at timestamptz default now()
);

-- One answer per user per question per event
create table if not exists live_quiz_answers (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references live_quiz_events(id) on delete cascade,
  user_id text not null,
  user_name text not null,
  question_id uuid not null references quiz_questions(id),
  question_index int not null,
  selected_option text not null,
  answer_locked_at timestamptz not null,
  response_ms int not null,
  points_earned numeric(6,2) not null,
  is_correct boolean not null,
  unique(event_id, user_id, question_index)
);

-- Aggregated live scores per user per event (upserted when event completes)
create table if not exists live_quiz_scores (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references live_quiz_events(id) on delete cascade,
  quiz_id uuid not null,
  quiz_title text not null,
  user_id text not null,
  user_name text not null,
  total_points numeric(8,2) not null default 0,
  correct_answers int not null default 0,
  total_questions int not null,
  finished_at timestamptz default now(),
  unique(event_id, user_id)
);

-- Indexes
create index if not exists live_quiz_events_status on live_quiz_events(status);
create index if not exists live_quiz_events_scheduled on live_quiz_events(scheduled_at desc);
create index if not exists live_quiz_answers_event on live_quiz_answers(event_id);
create index if not exists live_quiz_answers_user on live_quiz_answers(event_id, user_id);
create index if not exists live_quiz_scores_event on live_quiz_scores(event_id, total_points desc);
create index if not exists live_quiz_scores_user on live_quiz_scores(user_id);

-- RLS
alter table live_quiz_events enable row level security;
alter table live_quiz_answers enable row level security;
alter table live_quiz_scores enable row level security;

-- Policies
create policy "public read live events" on live_quiz_events for select using (true);
create policy "anon insert live events" on live_quiz_events for insert with check (true);
create policy "anon update live events" on live_quiz_events for update using (true);

create policy "public read live answers" on live_quiz_answers for select using (true);
create policy "anon insert live answers" on live_quiz_answers for insert with check (true);

create policy "public read live scores" on live_quiz_scores for select using (true);
create policy "anon insert live scores" on live_quiz_scores for insert with check (true);
create policy "anon update live scores" on live_quiz_scores for update using (true);

-- Enable realtime on live_quiz_events so clients react to question advances
-- Run this too:
-- alter publication supabase_realtime add table live_quiz_events;
-- alter publication supabase_realtime add table live_quiz_answers;
