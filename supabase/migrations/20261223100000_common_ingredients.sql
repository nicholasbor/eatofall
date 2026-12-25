-- Ingredients the AI may use when a day is planned without the pantry
-- ("Any ingredients" on the Today screen).
--
-- common_ingredients    an everyday name for each food most supermarkets sell,
--                       filled by seed/common_ingredients.sql
-- common_ingredients()  the whole list, for generate-meals
--
-- Why a list, instead of letting the AI use any name it likes: every ingredient
-- needs a food with the right calories and food group tags. Guessing the food
-- from a name is not safe enough when nobody checks it: "olives" is guessed as
-- olive oil, for example. Here every name was matched by hand.

create table public.common_ingredients (
  -- What the AI is offered and the recipe shows, e.g. "chicken breast"
  name     text primary key check (length(trim(name)) between 1 and 100),
  -- unique: one name per food, so a recipe never lists the same food twice
  food_id  bigint not null unique references public.foods (food_id) on delete cascade
);

comment on table public.common_ingredients is
  'Everyday supermarket foods the AI may use when a day is planned without the pantry.';

-- Shared reference data: security on with no policies, so only the backend can read it
alter table public.common_ingredients enable row level security;
revoke all on public.common_ingredients from anon, authenticated;
grant select on public.common_ingredients to service_role;

create function public.common_ingredients()
returns table (food_id bigint, name text)
language sql
stable
set search_path = ''
as $$
  select c.food_id, c.name
    from public.common_ingredients c
   order by c.name;
$$;

comment on function public.common_ingredients() is
  'Every ingredient offered to the AI when the pantry is not used. Backend only.';

revoke execute on function public.common_ingredients() from public, anon, authenticated;
grant execute on function public.common_ingredients() to service_role;
