-- Decorative milestones only. One private document per account, conditionally updated by version.
create table public.garden_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  version integer not null default 1 check (version > 0),
  layout jsonb check (jsonb_typeof(layout) = 'object'),
  growth jsonb not null default '{}' check (jsonb_typeof(growth) = 'object'),
  reflections date[] not null default '{}'
);
alter table public.garden_state enable row level security;
revoke all on public.garden_state from public, anon, authenticated;
grant select, insert, update, delete on public.garden_state to authenticated;
create policy garden_owner on public.garden_state for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Rebuild prior months without transferring diary content, measurements or product names.
-- Current month is merged with pending device edits by readRecords.
create function public.garden_months(before_date date)
returns jsonb language sql stable security invoker set search_path = '' as $$
  with activity as (
    select l.date as day, x.plant
    from public.daily_logs l
    cross join lateral (values
      (2, l.sleep_hours is not null or coalesce(l.sleep_quality,'') <> ''),
      (3, coalesce(l.mood,'') <> ''),
      (4, coalesce(l.mood,'') <> '' or l.energy_level is not null or l.sleep_hours is not null
        or coalesce(l.sleep_quality,'') <> '' or l.stress is not null or cardinality(l.symptoms)>0
        or btrim(coalesce(l.notes,'')) <> '' or cardinality(l.cravings)>0 or l.motivation is not null)
    ) x(plant, present)
    where l.user_id = (select auth.uid()) and x.present
    union all
    select date, 2 from public.health_data where user_id = (select auth.uid()) and sleep_duration_seconds > 0
    union all
    select l.date, case h.type when 'water' then 0 when 'sleep' then 2 else 3 end
    from public.habit_logs l join public.habits h on h.id=l.habit_id and h.user_id=l.user_id
    where l.user_id = (select auth.uid()) and h.type in ('water','sleep','mindfulness')
      and (l.completed or l.value > 0)
    union all
    select date, 1 from public.workout_logs where user_id = (select auth.uid())
    union all
    select entry_date, 5 from public.self_care_entries where user_id = (select auth.uid()) and kind='product'
    union all
    select unnest(array[start_date,completed_at]), 6 from public.custom_trackings where user_id = (select auth.uid())
  ), months as (
    select to_char(day,'YYYY-MM') as month,
      jsonb_build_array(
        count(distinct day) filter (where plant=0), count(distinct day) filter (where plant=1),
        count(distinct day) filter (where plant=2), count(distinct day) filter (where plant=3),
        count(distinct day) filter (where plant=4), count(distinct day) filter (where plant=5),
        count(distinct day) filter (where plant=6), 0
      ) as counts
    from activity where day < before_date group by 1
  )
  select coalesce(jsonb_object_agg(month,counts),'{}'::jsonb) from months;
$$;
revoke all on function public.garden_months(date) from public, anon;
grant execute on function public.garden_months(date) to authenticated;
