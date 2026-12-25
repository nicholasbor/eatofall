-- Swapping one meal saves the day as a new plan, in which every other meal is
-- the same recipe as before.
--
-- save_meal_plan, updated: a meal may carry "recipe_id" (a recipe the user
-- already has) instead of "recipe" (a new one). The kept meals then keep their
-- likes, and their amounts can't change. Everything else is as before.
create or replace function public.save_meal_plan(p_generation_id bigint, p_plan jsonb)
returns bigint
language plpgsql
set search_path = ''
as $$
declare
  v_user       uuid := auth.uid();
  v_plan_id    bigint;
  v_recipe_id  bigint;
  v_meal       jsonb;
  v_recipe     jsonb;
begin
  if v_user is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;

  insert into public.meal_plans (
    user_id, generation_id, plan_date,
    target_kcal, target_protein_g, target_fat_g, target_carbs_g,
    total_kcal, total_protein_g, total_fat_g, total_carbs_g)
  values (
    v_user, p_generation_id, (p_plan ->> 'plan_date')::date,
    (p_plan -> 'target' ->> 'kcal')::numeric,
    (p_plan -> 'target' ->> 'protein_g')::numeric,
    (p_plan -> 'target' ->> 'fat_g')::numeric,
    (p_plan -> 'target' ->> 'carbs_g')::numeric,
    (p_plan -> 'totals' ->> 'kcal')::numeric,
    (p_plan -> 'totals' ->> 'protein_g')::numeric,
    (p_plan -> 'totals' ->> 'fat_g')::numeric,
    (p_plan -> 'totals' ->> 'carbs_g')::numeric)
  returning plan_id into v_plan_id;

  -- Like a PL/SQL cursor FOR loop over the meals array
  for v_meal in select value from jsonb_array_elements(p_plan -> 'meals') loop
    if v_meal ? 'recipe_id' then
      -- A meal that stays: point at the user's own recipe again
      select r.recipe_id into v_recipe_id
        from public.recipes r
       where r.recipe_id = (v_meal ->> 'recipe_id')::bigint and r.user_id = v_user;
      if v_recipe_id is null then
        raise exception 'Recipe % is not one of the user''s', v_meal ->> 'recipe_id' using errcode = 'P0404';
      end if;
    else
      v_recipe := v_meal -> 'recipe';
      insert into public.recipes (
        user_id, name, cuisine, servings, ingredients_json, steps_json, prep_minutes,
        kcal_per_serving, protein_g, fat_g, carbs_g, source, model, origin_recipe_id)
      values (
        v_user,
        v_recipe ->> 'name',
        v_recipe ->> 'cuisine',
        coalesce((v_recipe ->> 'servings')::integer, 1),
        v_recipe -> 'ingredients',
        v_recipe -> 'steps',
        (v_recipe ->> 'prep_minutes')::integer,
        (v_recipe ->> 'kcal_per_serving')::numeric,
        (v_recipe ->> 'protein_g')::numeric,
        (v_recipe ->> 'fat_g')::numeric,
        (v_recipe ->> 'carbs_g')::numeric,
        'ai',
        v_recipe ->> 'model',
        -- Only accept an origin that is one of the user's own recipes
        (select r.recipe_id from public.recipes r
          where r.recipe_id = (v_recipe ->> 'origin_recipe_id')::bigint and r.user_id = v_user))
      returning recipe_id into v_recipe_id;
    end if;

    insert into public.meal_plan_entries (plan_id, slot, position, recipe_id, servings)
    values (
      v_plan_id,
      v_meal ->> 'slot',
      coalesce((v_meal ->> 'position')::smallint, 1),
      v_recipe_id,
      coalesce((v_meal ->> 'servings')::numeric, 1));
  end loop;

  perform public.finish_meal_generation(p_generation_id, coalesce((p_plan ->> 'ai_calls')::integer, 0));

  return v_plan_id;
end;
$$;
