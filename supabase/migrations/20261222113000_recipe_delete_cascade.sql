-- Lets a user be deleted.
--
-- Deleting a user deletes their recipes, but meal_plan_entries still pointed at
-- those recipes and its foreign key had no ON DELETE action, so Postgres blocked
-- the whole delete (SQLSTATE 23503, like ORA-02292 in Oracle).
-- Now deleting a recipe also deletes the meal plan entries that use it.

alter table public.meal_plan_entries
  drop constraint meal_plan_entries_recipe_id_fkey,
  add constraint meal_plan_entries_recipe_id_fkey
    foreign key (recipe_id) references public.recipes (recipe_id) on delete cascade;
