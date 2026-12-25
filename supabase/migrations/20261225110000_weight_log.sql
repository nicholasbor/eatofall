-- The weight log screen: one weigh-in a day, on the weight_log table from M4.
--
-- Unlike save_profile(), a weigh-in is always saved. What someone weighs is a
-- fact, even when it means their goal date is no longer safe. The target is
-- checked again every time it is used, so meals stay blocked until the goal is
-- changed.

/* The user's weigh-ins, newest first. */
create or replace function public.get_weight_log()
returns jsonb
language sql
stable
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('logged_on', w.logged_on, 'weight_kg', w.weight_kg)
                            order by w.logged_on desc), '[]')
    from (select l.logged_on, l.weight_kg
            from public.weight_log l
           where l.user_id = auth.uid()
           order by l.logged_on desc
           limit 400) w;
$$;

/* Saves today's weigh-in; a second one on the same day replaces the first.
   An unchanged weight is logged too, so the target is worked out from today. */
create or replace function public.log_weight(p_weight_kg numeric, p_today date)
returns jsonb
language plpgsql
set search_path = ''
as $$
begin
  -- A weigh-in dated later than today (a phone with a wrong clock) would hide this one
  delete from public.weight_log l where l.user_id = auth.uid() and l.logged_on > p_today;
  insert into public.weight_log (user_id, logged_on, weight_kg)
  values (auth.uid(), p_today, p_weight_kg)
  on conflict (user_id, logged_on) do update set weight_kg = excluded.weight_kg;

  return jsonb_build_object('account', public.get_account(), 'weights', public.get_weight_log());
end;
$$;

revoke execute on function public.get_weight_log(), public.log_weight(numeric, date) from public, anon, authenticated;
grant execute on function public.get_weight_log(), public.log_weight(numeric, date) to authenticated;
