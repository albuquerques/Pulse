-- Bookkeeping only. The domain tables (events, push_subscriptions and whatever
-- Better Auth generates) belong to T4; T1 just establishes how migrations run.
create table if not exists schema_migrations (
  name       text primary key,
  applied_at timestamptz not null default now()
);
