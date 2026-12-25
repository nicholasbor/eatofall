-- "Plan different meals" used to say nothing to the AI about what was already
-- planned. generate-meals now passes these names on, so it can avoid them.

/* Names of the meals planned for a date and the 2 days before it, newest plan
   first. Counts every plan for a day, not only the current one, so planning
   again and again doesn't go back to the first answer. At most 40 names. */
create or replace function public.recent_meal_names(p_date date)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select coalesce(jsonb_agg(n.name order by n.last_planned desc, n.name), '[]')
    from (select r.name, max(p.created_at) as last_planned
            from public.meal_plans p
            join public.meal_plan_entries e on e.plan_id = p.plan_id
            join public.recipes r on r.recipe_id = e.recipe_id
           where p.user_id = auth.uid()
             and p.plan_date between p_date - 2 and p_date
           group by r.name
           order by last_planned desc, r.name
           limit 40) n;
$$;

revoke execute on function public.recent_meal_names(date) from public, anon, authenticated;
grant execute on function public.recent_meal_names(date) to authenticated;
