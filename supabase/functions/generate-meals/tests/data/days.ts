// 47 made-up days for measuring how often meal generation succeeds.
//
// Written BEFORE any change to the fitting or retry code, and never edited to
// raise the pass rate: if a day fails, fix the code or report it. Foods are
// real (foods.json comes from supabase/seed/fsanz_foods.sql); amounts are the
// round, slightly wrong ones a small AI model writes. Some answers also break
// a rule on purpose: an ingredient that isn't allowed, a missing snack, a
// meal far too big or small, a name that doesn't match.
//
// `first` is the AI's answer to the first question. `again` is what it writes
// for a slot when asked about that slot again: usually better, never perfect.
// A meal reads "slot | name | ingredient grams, ingredient grams".
//
// `reachable: false` marks pantries that can't make the target with sensible
// portions, whoever writes the recipes. They must be refused, not passed.

export type Goal = "lose_fat" | "recomposition" | "maintenance";

export interface FakeDay {
  name: string;
  kcal: number;
  /** Body weight and goal decide the default macros (_shared/logic/macros.ts). */
  kg: number;
  goal: Goal;
  /** The user's own protein, fat and carbs, instead of the default split. */
  macros?: [number, number, number];
  meals: number;
  snacks: number;
  /** Pantry items, or "any" for the whole common ingredients list. */
  pantry: string;
  exclude_group?: string[];
  exclude_food?: string[];
  reachable?: false;
  first: string[];
  again: string[];
}

const BASIC_PANTRY =
  "chicken breast, white rice, broccoli, eggs, rolled oats, milk, banana, olive oil, brown onion, garlic, carrot";
const LEAN =
  "chicken breast, turkey breast, canned tuna in springwater, egg whites, white rice, rolled oats, skim milk, broccoli, green beans, banana, almonds, olive oil";
const CARBY =
  "dry pasta, white rice, white bread, potato, tinned tomatoes, cheddar cheese, eggs, milk, banana, honey, brown onion, olive oil, chicken thigh";
const VEGO =
  "firm tofu, eggs, canned chickpeas, dried red lentils, natural yoghurt, feta, brown rice, wholemeal bread, baby spinach, tomato, tinned tomatoes, brown onion, garlic, curry powder, coconut milk, almonds, apple, olive oil";
const FAMILY =
  "beef mince, chicken thigh, bacon, eggs, milk, cheddar cheese, natural yoghurt, dry pasta, white rice, wholemeal bread, potato, carrot, brown onion, garlic, frozen corn kernels, cooked frozen peas, tinned tomatoes, apple, banana, peanut butter, butter, olive oil, soy sauce";

export const DAYS: FakeDay[] = [
  // --- Small pantries -------------------------------------------------------
  {
    name: "small pantry, 2,000 kcal, lose fat",
    kcal: 2000, kg: 80, goal: "lose_fat", meals: 3, snacks: 1, pantry: BASIC_PANTRY,
    first: [
      "breakfast | Banana porridge | rolled oats 60, milk 250, banana 100",
      "lunch | Chicken fried rice | chicken breast 150, white rice 75, eggs 50, carrot 60, brown onion 40, garlic 3, olive oil 5",
      "dinner | Chicken and broccoli with rice | chicken breast 200, white rice 80, broccoli 150, garlic 5, olive oil 5",
      "snack | Banana and milk | banana 100, milk 200",
    ],
    again: [
      "breakfast | Banana porridge with egg | rolled oats 60, milk 250, banana 100, eggs 50",
      "lunch | Egg fried rice with chicken | chicken breast 100, white rice 80, eggs 100, carrot 60, brown onion 40, olive oil 10",
      "dinner | Garlic chicken with rice | chicken breast 170, white rice 90, broccoli 150, garlic 5, olive oil 15",
      "snack | Banana milkshake | banana 120, milk 250",
    ],
  },
  {
    name: "small pantry, 1,300 kcal, lose fat",
    kcal: 1300, kg: 55, goal: "lose_fat", meals: 3, snacks: 0, pantry: BASIC_PANTRY,
    first: [
      "breakfast | Porridge with banana | rolled oats 50, milk 200, banana 100",
      "lunch | Chicken and vegetable rice | chicken breast 150, white rice 60, carrot 80, broccoli 100, olive oil 5",
      "dinner | Chicken stir-fry | chicken breast 180, white rice 60, broccoli 150, brown onion 50, garlic 5, olive oil 10",
    ],
    again: [
      "breakfast | Banana oats | rolled oats 45, milk 150, banana 80",
      "lunch | Broccoli omelette with rice | eggs 150, broccoli 100, white rice 40, olive oil 5",
      "dinner | Chicken with rice and carrot | chicken breast 170, white rice 50, carrot 100, olive oil 8",
    ],
  },
  {
    name: "small pantry, 3,000 kcal, maintenance",
    kcal: 3000, kg: 85, goal: "maintenance", meals: 3, snacks: 2, pantry: BASIC_PANTRY,
    first: [
      "breakfast | Banana porridge with eggs | rolled oats 100, milk 300, banana 120, eggs 100",
      "lunch | Chicken rice bowl | chicken breast 180, white rice 120, broccoli 100, carrot 60, olive oil 10",
      "dinner | Garlic chicken and rice | chicken breast 220, white rice 130, broccoli 150, brown onion 60, garlic 6, olive oil 15",
      "snack | Banana and milk | banana 120, milk 300",
      "snack | Boiled eggs | eggs 100",
    ],
    again: [
      "breakfast | Big banana porridge | rolled oats 110, milk 350, banana 150",
      "lunch | Egg fried rice | eggs 150, white rice 130, carrot 80, brown onion 50, olive oil 15",
      "dinner | Chicken pilaf | chicken breast 180, white rice 140, carrot 80, brown onion 60, garlic 5, olive oil 20",
      "snack | Oat banana smoothie | rolled oats 40, banana 120, milk 250",
      "snack | Banana and boiled egg | banana 120, eggs 50",
    ],
  },
  {
    name: "eight items, 1,800 kcal, two meals",
    kcal: 1800, kg: 70, goal: "lose_fat", meals: 2, snacks: 1,
    pantry: "eggs, wholemeal bread, cheddar cheese, tomato, canned tuna in springwater, dry pasta, olive oil, apple",
    first: [
      "lunch | Tuna and cheese toastie | wholemeal bread 120, canned tuna in springwater 150, cheddar cheese 40, tomato 80",
      "dinner | Tuna tomato pasta | dry pasta 100, canned tuna in springwater 185, tomato 200, olive oil 10",
      "snack | Apple with cheese | apple 150, cheddar cheese 25",
    ],
    again: [
      "lunch | Tuna melt | wholemeal bread 140, canned tuna in springwater 180, cheddar cheese 30, tomato 80, olive oil 5",
      "dinner | Tuna pasta | dry pasta 110, canned tuna in springwater 200, tomato 150, olive oil 12",
      "snack | Boiled egg and apple | eggs 50, apple 150",
    ],
  },
  {
    name: "student cupboard, 2,200 kcal",
    kcal: 2200, kg: 72, goal: "maintenance", meals: 3, snacks: 1,
    pantry: "white bread, peanut butter, eggs, milk, dry pasta, tinned tomatoes, canned kidney beans, cheddar cheese, banana",
    first: [
      "breakfast | Peanut butter toast with banana | white bread 80, peanut butter 30, banana 100",
      "lunch | Bean and cheese toastie | white bread 100, canned kidney beans 120, cheddar cheese 40",
      "dinner | Tomato bean pasta | dry pasta 100, tinned tomatoes 200, canned kidney beans 150, cheddar cheese 30",
      "snack | Glass of milk and banana | milk 250, banana 100",
    ],
    again: [
      "breakfast | Scrambled eggs on toast | eggs 150, white bread 80, milk 30",
      "lunch | Egg and bean toast | eggs 100, white bread 90, canned kidney beans 150",
      "dinner | Cheesy bean pasta | dry pasta 100, tinned tomatoes 200, canned kidney beans 180, cheddar cheese 40",
      "snack | Peanut butter banana | banana 100, peanut butter 20",
    ],
  },
  {
    name: "six items, 1,500 kcal",
    kcal: 1500, kg: 60, goal: "lose_fat", meals: 3, snacks: 0,
    pantry: "eggs, potato, chicken thigh, natural yoghurt, frozen corn kernels, apple",
    first: [
      "breakfast | Yoghurt with apple | natural yoghurt 200, apple 150",
      "lunch | Potato and corn omelette | eggs 150, potato 200, frozen corn kernels 60",
      "dinner | Chicken with potato and corn | chicken thigh 200, potato 250, frozen corn kernels 80",
    ],
    again: [
      "breakfast | Apple yoghurt bowl | natural yoghurt 250, apple 150",
      "lunch | Chicken potato salad | chicken thigh 150, potato 250, natural yoghurt 50",
      "dinner | Chicken and corn hash | chicken thigh 220, potato 280, frozen corn kernels 100",
    ],
  },
  {
    name: "small vegetarian pantry, 1,900 kcal",
    kcal: 1900, kg: 65, goal: "maintenance", meals: 3, snacks: 1,
    pantry: "eggs, natural yoghurt, rolled oats, canned chickpeas, white rice, baby spinach, tomato, feta, olive oil, honey",
    first: [
      "breakfast | Honey yoghurt oats | rolled oats 50, natural yoghurt 200, honey 15",
      "lunch | Chickpea spinach salad with feta | canned chickpeas 200, baby spinach 60, tomato 100, feta 40, olive oil 10",
      "dinner | Spinach egg rice | white rice 80, eggs 100, baby spinach 80, tomato 80, olive oil 8",
      "snack | Yoghurt with honey | natural yoghurt 150, honey 10",
    ],
    again: [
      "breakfast | Yoghurt oats | rolled oats 60, natural yoghurt 250, honey 10",
      "lunch | Chickpea rice bowl | canned chickpeas 180, white rice 50, feta 50, tomato 100",
      "dinner | Spinach and feta omelette with rice | eggs 150, white rice 70, feta 40, baby spinach 80",
      "snack | Boiled eggs | eggs 100",
    ],
  },

  // --- Lean pantries (the kind that failed for real) ------------------------
  {
    name: "lean pantry, 2,000 kcal, lose fat",
    kcal: 2000, kg: 75, goal: "lose_fat", meals: 3, snacks: 1, pantry: LEAN,
    first: [
      "breakfast | Egg white oats with banana | rolled oats 60, egg whites 150, skim milk 200, banana 100",
      "lunch | Tuna rice bowl | canned tuna in springwater 185, white rice 75, green beans 100",
      "dinner | Chicken with rice and broccoli | chicken breast 220, white rice 80, broccoli 200, olive oil 5",
      "snack | Skim milk and banana | skim milk 250, banana 100",
    ],
    again: [
      "breakfast | Banana almond porridge | rolled oats 60, skim milk 250, banana 100, almonds 15",
      "lunch | Tuna and green bean rice | canned tuna in springwater 150, white rice 80, green beans 100, olive oil 10",
      "dinner | Chicken with almond green beans | chicken breast 180, white rice 80, green beans 150, almonds 15, olive oil 10",
      "snack | Almonds and banana | almonds 25, banana 100",
    ],
  },
  {
    name: "lean pantry, 1,400 kcal, lose fat",
    kcal: 1400, kg: 58, goal: "lose_fat", meals: 3, snacks: 1, pantry: LEAN,
    first: [
      "breakfast | Egg white scramble with oats | egg whites 200, rolled oats 40, skim milk 150",
      "lunch | Turkey rice salad | turkey breast 150, white rice 50, green beans 100",
      "dinner | Chicken and broccoli | chicken breast 200, broccoli 200, white rice 50",
      "snack | Banana | banana 120",
    ],
    again: [
      "breakfast | Oats with banana and almonds | rolled oats 40, skim milk 200, banana 80, almonds 10",
      "lunch | Turkey rice bowl | turkey breast 120, white rice 60, broccoli 100, olive oil 8",
      "dinner | Chicken with rice | chicken breast 150, white rice 60, green beans 150, olive oil 10",
      "snack | Almonds and skim milk | almonds 15, skim milk 150",
    ],
  },
  {
    name: "lean pantry, 2,600 kcal, recomposition",
    kcal: 2600, kg: 85, goal: "recomposition", meals: 3, snacks: 2, pantry: LEAN,
    first: [
      "breakfast | Protein oats | rolled oats 80, egg whites 200, skim milk 250, banana 100",
      "lunch | Chicken rice bowl | chicken breast 200, white rice 100, broccoli 150",
      "dinner | Turkey with rice and beans | turkey breast 250, white rice 110, green beans 150, olive oil 10",
      "snack | Tuna on rice | canned tuna in springwater 95, white rice 40",
      "snack | Banana and almonds | banana 120, almonds 20",
    ],
    again: [
      "breakfast | Almond banana porridge | rolled oats 90, skim milk 300, banana 120, almonds 20",
      "lunch | Chicken and almond rice | chicken breast 180, white rice 100, broccoli 150, almonds 20, olive oil 10",
      "dinner | Turkey rice with green beans | turkey breast 200, white rice 110, green beans 150, olive oil 18",
      "snack | Banana smoothie | banana 120, skim milk 250, almonds 10",
      "snack | Almonds | almonds 30",
    ],
  },
  {
    name: "very lean day with no fat sources used, 1,800 kcal",
    kcal: 1800, kg: 70, goal: "lose_fat", meals: 3, snacks: 1, pantry: LEAN,
    first: [
      "breakfast | Banana oats with skim milk | rolled oats 60, skim milk 250, banana 100",
      "lunch | Tuna and broccoli rice | canned tuna in springwater 200, white rice 70, broccoli 150",
      "dinner | Turkey and green beans | turkey breast 250, white rice 70, green beans 150",
      "snack | Egg whites on rice | egg whites 150, white rice 30",
    ],
    again: [
      "breakfast | Banana almond oats | rolled oats 50, skim milk 200, banana 100, almonds 20",
      "lunch | Tuna rice with olive oil | canned tuna in springwater 150, white rice 70, broccoli 150, olive oil 12",
      "dinner | Turkey with rice | turkey breast 200, white rice 75, green beans 150, olive oil 12",
      "snack | Banana and almonds | banana 80, almonds 20",
    ],
  },
  {
    name: "lean pantry with fish, 1,700 kcal",
    kcal: 1700, kg: 64, goal: "lose_fat", meals: 3, snacks: 1,
    pantry: "barramundi fillet, prawns, cottage cheese, egg whites, eggs, quinoa, sweet potato, zucchini, baby spinach, lemon juice, garlic, olive oil, strawberries, natural yoghurt",
    first: [
      "breakfast | Spinach egg white omelette | egg whites 150, eggs 50, baby spinach 50, cottage cheese 60",
      "lunch | Prawn quinoa salad | prawns 180, quinoa 60, zucchini 100, lemon juice 15",
      "dinner | Lemon barramundi with sweet potato | barramundi fillet 200, sweet potato 250, zucchini 100, garlic 5, lemon juice 15, olive oil 5",
      "snack | Yoghurt with strawberries | natural yoghurt 150, strawberries 100",
    ],
    again: [
      "breakfast | Sweet potato and egg hash | sweet potato 200, eggs 100, baby spinach 50, olive oil 5",
      "lunch | Garlic prawn quinoa | prawns 150, quinoa 80, zucchini 100, garlic 5, olive oil 12",
      "dinner | Barramundi with quinoa | barramundi fillet 180, quinoa 80, baby spinach 60, olive oil 12, lemon juice 10",
      "snack | Strawberry yoghurt | natural yoghurt 200, strawberries 150",
    ],
  },
  {
    name: "kangaroo and vegetables, 2,100 kcal, recomposition",
    kcal: 2100, kg: 78, goal: "recomposition", meals: 3, snacks: 1,
    pantry: "kangaroo steak, egg whites, whey protein powder, rolled oats, sweet potato, brown rice, broccoli, red capsicum, blueberries, almond milk, peanut butter, olive oil",
    first: [
      "breakfast | Blueberry protein oats | rolled oats 70, whey protein powder 30, almond milk 250, blueberries 80",
      "lunch | Kangaroo rice bowl | kangaroo steak 180, brown rice 75, red capsicum 80, broccoli 100",
      "dinner | Kangaroo steak with sweet potato | kangaroo steak 200, sweet potato 300, broccoli 150, olive oil 5",
      "snack | Protein shake | whey protein powder 30, almond milk 300",
    ],
    again: [
      "breakfast | Peanut butter oats | rolled oats 80, almond milk 250, peanut butter 20, blueberries 80",
      "lunch | Kangaroo and rice | kangaroo steak 150, brown rice 90, red capsicum 100, olive oil 10",
      "dinner | Kangaroo with sweet potato mash | kangaroo steak 180, sweet potato 350, broccoli 100, olive oil 12",
      "snack | Blueberry smoothie | blueberries 100, almond milk 250, peanut butter 20, whey protein powder 15",
    ],
  },

  // --- Carb-heavy pantries --------------------------------------------------
  {
    name: "carb-heavy pantry, 2,000 kcal, maintenance",
    kcal: 2000, kg: 65, goal: "maintenance", meals: 3, snacks: 1, pantry: CARBY,
    first: [
      "breakfast | Honey banana toast | white bread 80, honey 20, banana 100",
      "lunch | Tomato pasta with cheese | dry pasta 100, tinned tomatoes 200, cheddar cheese 30, olive oil 5",
      "dinner | Chicken with potato | chicken thigh 180, potato 300, brown onion 50, olive oil 8",
      "snack | Banana and milk | banana 100, milk 200",
    ],
    again: [
      "breakfast | Eggs on toast | eggs 100, white bread 80",
      "lunch | Chicken tomato pasta | chicken thigh 120, dry pasta 80, tinned tomatoes 200, cheddar cheese 20",
      "dinner | Chicken rice with onion | chicken thigh 200, white rice 80, brown onion 60, olive oil 5",
      "snack | Milk and boiled egg | milk 200, eggs 50",
    ],
  },
  {
    name: "carb-heavy pantry, 1,600 kcal, lose fat",
    kcal: 1600, kg: 68, goal: "lose_fat", meals: 3, snacks: 0, pantry: CARBY,
    first: [
      "breakfast | Banana on toast | white bread 70, banana 100, honey 10",
      "lunch | Potato and egg salad | potato 250, eggs 100, olive oil 5",
      "dinner | Chicken tomato pasta | chicken thigh 150, dry pasta 90, tinned tomatoes 200, brown onion 50",
    ],
    again: [
      "breakfast | Scrambled eggs on toast | eggs 150, white bread 50, milk 30",
      "lunch | Chicken and potato | chicken thigh 180, potato 200",
      "dinner | Chicken pasta | chicken thigh 220, dry pasta 70, tinned tomatoes 200",
    ],
  },
  {
    name: "carb-heavy pantry, 2,800 kcal",
    kcal: 2800, kg: 80, goal: "maintenance", meals: 3, snacks: 2, pantry: CARBY,
    first: [
      "breakfast | Banana honey toast with milk | white bread 120, banana 120, honey 20, milk 250",
      "lunch | Cheesy tomato pasta | dry pasta 130, tinned tomatoes 250, cheddar cheese 40",
      "dinner | Chicken rice | chicken thigh 220, white rice 120, brown onion 60, olive oil 10",
      "snack | Banana | banana 150",
      "snack | Cheese toast | white bread 60, cheddar cheese 30",
    ],
    again: [
      "breakfast | Eggs on toast with milk | eggs 150, white bread 120, milk 250",
      "lunch | Chicken cheese pasta | chicken thigh 150, dry pasta 110, tinned tomatoes 200, cheddar cheese 30",
      "dinner | Chicken with rice and tomato | chicken thigh 280, white rice 110, tinned tomatoes 150, olive oil 5",
      "snack | Milk and banana | milk 300, banana 120",
      "snack | Egg toast | eggs 100, white bread 50",
    ],
  },
  {
    name: "pasta night pantry, 2,300 kcal",
    kcal: 2300, kg: 74, goal: "maintenance", meals: 2, snacks: 2,
    pantry: "dry wholemeal pasta, beef mince, tomato passata, parmesan, mozzarella, garlic, brown onion, zucchini, fresh basil, sourdough bread, ricotta, honey, pear, walnuts, olive oil",
    first: [
      "lunch | Ricotta toast with pear | sourdough bread 120, ricotta 100, pear 100, honey 15",
      "dinner | Spaghetti bolognese | dry wholemeal pasta 120, beef mince 150, tomato passata 200, brown onion 60, garlic 5, parmesan 15, olive oil 10",
      "snack | Pear and walnuts | pear 150, walnuts 20",
      "snack | Honey ricotta | ricotta 100, honey 10",
    ],
    again: [
      "lunch | Zucchini and mozzarella toast | sourdough bread 130, mozzarella 80, zucchini 100, olive oil 5",
      "dinner | Beef pasta bake | dry wholemeal pasta 120, beef mince 200, tomato passata 200, mozzarella 30, garlic 5",
      "snack | Pear with ricotta | pear 150, ricotta 80",
      "snack | Walnut toast | sourdough bread 40, walnuts 15",
    ],
  },
  {
    name: "rice and noodles pantry, 1,900 kcal, lose fat",
    kcal: 1900, kg: 72, goal: "lose_fat", meals: 3, snacks: 0,
    pantry: "white rice, dry soba noodles, firm tofu, pork fillet, eggs, bok choy, carrot, spring onion, soy sauce, sesame oil, ginger, garlic, mandarin, mango",
    first: [
      "breakfast | Egg fried rice | white rice 80, eggs 50, carrot 50, spring onion 15, soy sauce 10",
      "lunch | Soba noodles with tofu | dry soba noodles 90, firm tofu 100, bok choy 100, soy sauce 15, ginger 5",
      "dinner | Pork and bok choy with rice | pork fillet 180, white rice 90, bok choy 150, garlic 5, soy sauce 15",
    ],
    again: [
      "breakfast | Omelette with rice | eggs 150, white rice 50, spring onion 15, sesame oil 3",
      "lunch | Pork soba | pork fillet 150, dry soba noodles 80, bok choy 100, soy sauce 15, sesame oil 8",
      "dinner | Pork and tofu stir-fry | pork fillet 180, firm tofu 80, white rice 80, bok choy 100, sesame oil 8, soy sauce 15",
    ],
  },

  // --- Vegetarian and vegan -------------------------------------------------
  {
    name: "vegetarian pantry, 1,900 kcal, maintenance",
    kcal: 1900, kg: 62, goal: "maintenance", meals: 3, snacks: 1, pantry: VEGO,
    exclude_group: ["meat", "fish", "shellfish"],
    first: [
      "breakfast | Yoghurt with apple and almonds | natural yoghurt 200, apple 100, almonds 20",
      "lunch | Spinach feta toast with egg | wholemeal bread 80, feta 40, baby spinach 40, eggs 50, tomato 80",
      "dinner | Red lentil curry with rice | dried red lentils 70, coconut milk 100, brown rice 70, tinned tomatoes 150, brown onion 60, garlic 5, curry powder 6, olive oil 10",
      "snack | Boiled egg | eggs 50",
    ],
    again: [
      "breakfast | Scrambled eggs on toast | eggs 100, wholemeal bread 80, tomato 80",
      "lunch | Chickpea and feta salad | canned chickpeas 200, feta 40, tomato 100, baby spinach 40, olive oil 5",
      "dinner | Tofu curry with rice | firm tofu 180, coconut milk 60, brown rice 80, curry powder 6, brown onion 60, baby spinach 50",
      "snack | Apple and yoghurt | apple 150, natural yoghurt 150",
    ],
  },
  {
    name: "vegetarian pantry, 1,600 kcal, lose fat",
    kcal: 1600, kg: 60, goal: "lose_fat", meals: 3, snacks: 1, pantry: VEGO,
    exclude_group: ["meat", "fish", "shellfish"],
    first: [
      "breakfast | Apple yoghurt bowl | natural yoghurt 200, apple 150, almonds 10",
      "lunch | Chickpea spinach salad | canned chickpeas 150, baby spinach 50, tomato 100, feta 30, olive oil 5",
      "dinner | Tofu curry | firm tofu 150, brown rice 60, coconut milk 80, tinned tomatoes 100, curry powder 5, brown onion 50",
      "snack | Boiled egg on toast | eggs 50, wholemeal bread 40",
    ],
    again: [
      "breakfast | Eggs on toast with spinach | eggs 150, wholemeal bread 50, baby spinach 40",
      "lunch | Tofu and spinach salad | firm tofu 180, baby spinach 60, tomato 100, wholemeal bread 50",
      "dinner | Lentil and tofu curry | dried red lentils 70, firm tofu 120, brown rice 40, tinned tomatoes 150, curry powder 5",
      "snack | Yoghurt | natural yoghurt 200",
    ],
  },
  {
    name: "vegan pantry, 2,100 kcal, maintenance",
    kcal: 2100, kg: 68, goal: "maintenance", meals: 3, snacks: 1,
    pantry: "firm tofu, soy milk, rolled oats, canned chickpeas, dried green lentils, quinoa, wholemeal bread, peanut butter, hummus, avocado, tomato, baby spinach, mushrooms, red capsicum, soy sauce, garlic, banana, blueberries, olive oil",
    exclude_group: ["meat", "fish", "shellfish", "dairy", "egg"],
    first: [
      "breakfast | Blueberry soy porridge | rolled oats 60, soy milk 250, blueberries 80",
      "lunch | Hummus and avocado sandwich | wholemeal bread 100, hummus 50, avocado 60, tomato 60",
      "dinner | Tofu mushroom quinoa | firm tofu 150, quinoa 75, mushrooms 100, baby spinach 50, soy sauce 15, garlic 5, olive oil 10",
      "snack | Banana with peanut butter | banana 100, peanut butter 20",
    ],
    again: [
      "breakfast | Peanut butter porridge | rolled oats 60, soy milk 300, peanut butter 15, banana 80",
      "lunch | Chickpea quinoa salad | canned chickpeas 200, quinoa 40, tomato 100, red capsicum 80",
      "dinner | Lentil and tofu bowl | dried green lentils 70, firm tofu 180, red capsicum 100, mushrooms 80, olive oil 5",
      "snack | Soy banana smoothie | soy milk 300, banana 100",
    ],
  },
  {
    name: "vegan pantry, 1,700 kcal, high protein goal",
    kcal: 1700, kg: 60, goal: "lose_fat", meals: 3, snacks: 1,
    pantry: "firm tofu, soy milk, cooked lentils, canned kidney beans, brown rice, rolled oats, broccoli, tinned tomatoes, brown onion, garlic, ground cumin, paprika, apple, pumpkin seeds, vegetable oil",
    exclude_group: ["meat", "fish", "shellfish", "dairy", "egg"],
    first: [
      "breakfast | Apple porridge | rolled oats 50, soy milk 250, apple 100",
      "lunch | Lentil and rice bowl | cooked lentils 200, brown rice 50, broccoli 100, pumpkin seeds 10",
      "dinner | Tofu bean chilli | firm tofu 150, canned kidney beans 150, tinned tomatoes 200, brown onion 60, garlic 5, ground cumin 3, paprika 3, vegetable oil 5",
      "snack | Pumpkin seeds and apple | pumpkin seeds 20, apple 100",
    ],
    again: [
      "breakfast | Tofu scramble with beans | firm tofu 200, canned kidney beans 100, tinned tomatoes 100",
      "lunch | Tofu lentil bowl | firm tofu 150, cooked lentils 200, broccoli 100",
      "dinner | Lentil and tofu stew | cooked lentils 250, firm tofu 150, tinned tomatoes 150, brown rice 40, ground cumin 3",
      "snack | Soy milk and apple | soy milk 250, apple 100",
    ],
  },

  // --- Family pantries ------------------------------------------------------
  {
    name: "family pantry, 2,400 kcal, maintenance",
    kcal: 2400, kg: 78, goal: "maintenance", meals: 3, snacks: 1, pantry: FAMILY,
    first: [
      "breakfast | Bacon and egg toast | bacon 50, eggs 100, wholemeal bread 80, butter 5",
      "lunch | Chicken fried rice | chicken thigh 130, white rice 80, cooked frozen peas 50, frozen corn kernels 50, soy sauce 15, olive oil 10",
      "dinner | Spaghetti bolognese | dry pasta 100, beef mince 150, tinned tomatoes 200, brown onion 60, carrot 50, garlic 5, cheddar cheese 20, olive oil 10",
      "snack | Apple with peanut butter | apple 150, peanut butter 20",
    ],
    again: [
      "breakfast | Banana yoghurt with toast | natural yoghurt 200, banana 120, wholemeal bread 70",
      "lunch | Chicken rice with peas | chicken thigh 130, white rice 100, cooked frozen peas 80, soy sauce 15",
      "dinner | Beef pasta | dry pasta 130, beef mince 150, tinned tomatoes 250, carrot 80, brown onion 60",
      "snack | Banana and milk | banana 120, milk 200",
    ],
  },
  {
    name: "family pantry, 1,700 kcal, lose fat",
    kcal: 1700, kg: 70, goal: "lose_fat", meals: 3, snacks: 1, pantry: FAMILY,
    first: [
      "breakfast | Eggs and bacon | eggs 100, bacon 40, wholemeal bread 40",
      "lunch | Chicken and corn salad | chicken thigh 150, frozen corn kernels 80, carrot 60, olive oil 10",
      "dinner | Beef mince with potato | beef mince 180, potato 250, cooked frozen peas 80, brown onion 50, olive oil 8",
      "snack | Cheese and apple | cheddar cheese 30, apple 100",
    ],
    again: [
      "breakfast | Yoghurt with banana | natural yoghurt 250, banana 120",
      "lunch | Chicken rice bowl | chicken thigh 160, white rice 60, carrot 60, frozen corn kernels 50",
      "dinner | Beef and potato hash | beef mince 180, potato 300, cooked frozen peas 80",
      "snack | Milk and apple | milk 200, apple 150",
    ],
  },
  {
    name: "family pantry, too rich, 2,000 kcal",
    kcal: 2000, kg: 76, goal: "lose_fat", meals: 3, snacks: 1, pantry: FAMILY,
    first: [
      "breakfast | Bacon and cheese omelette | eggs 150, bacon 50, cheddar cheese 30, butter 10",
      "lunch | Buttery chicken and potato | chicken thigh 180, potato 200, butter 15",
      "dinner | Cheesy beef pasta | beef mince 200, dry pasta 80, cheddar cheese 40, tinned tomatoes 150, olive oil 10",
      "snack | Peanut butter toast | wholemeal bread 40, peanut butter 25",
    ],
    again: [
      "breakfast | Egg on toast with yoghurt | eggs 50, wholemeal bread 80, natural yoghurt 150",
      "lunch | Chicken and vegetable rice | chicken thigh 180, white rice 80, carrot 80, cooked frozen peas 60",
      "dinner | Beef pasta with peas | beef mince 180, dry pasta 100, cooked frozen peas 80, tinned tomatoes 200",
      "snack | Banana and yoghurt | banana 100, natural yoghurt 100",
    ],
  },
  {
    name: "family pantry, uses an ingredient that isn't there, 2,200 kcal",
    kcal: 2200, kg: 80, goal: "lose_fat", meals: 3, snacks: 1, pantry: FAMILY,
    first: [
      "breakfast | Banana porridge | rolled oats 60, milk 250, banana 100",
      "lunch | Chicken sandwich | chicken thigh 150, wholemeal bread 100, cheddar cheese 20, carrot 50",
      "dinner | Beef stir-fry with rice | beef mince 200, white rice 90, carrot 80, cooked frozen peas 60, soy sauce 15, garlic 5, sesame oil 5",
      "snack | Yoghurt and apple | natural yoghurt 150, apple 100",
    ],
    again: [
      "breakfast | Eggs on toast with milk | eggs 100, wholemeal bread 80, milk 200",
      "lunch | Chicken and potato salad | chicken thigh 180, potato 250, natural yoghurt 50",
      "dinner | Beef and vegetable rice | beef mince 200, white rice 90, carrot 80, cooked frozen peas 60, soy sauce 15",
      "snack | Banana yoghurt | natural yoghurt 200, banana 100",
    ],
  },
  {
    name: "family pantry, meals written for four, 2,300 kcal",
    kcal: 2300, kg: 82, goal: "lose_fat", meals: 3, snacks: 1, pantry: FAMILY,
    first: [
      "breakfast | Yoghurt with banana and toast | natural yoghurt 200, banana 100, wholemeal bread 80, peanut butter 15",
      "lunch | Chicken fried rice | chicken thigh 150, white rice 80, eggs 50, cooked frozen peas 60, soy sauce 15",
      "dinner | Family spaghetti bolognese | dry pasta 400, beef mince 700, tinned tomatoes 800, brown onion 200, carrot 200, garlic 15, olive oil 30",
      "snack | Apple and milk | apple 150, milk 250",
    ],
    again: [
      "breakfast | Eggs and toast | eggs 150, wholemeal bread 80",
      "lunch | Chicken with rice and carrot | chicken thigh 200, white rice 90, carrot 80",
      "dinner | Spaghetti bolognese | dry pasta 100, beef mince 180, tinned tomatoes 200, brown onion 50, carrot 50, garlic 4, olive oil 5",
      "snack | Yoghurt and apple | natural yoghurt 200, apple 150",
    ],
  },
  {
    name: "family pantry, forgets the snack, 2,100 kcal",
    kcal: 2100, kg: 70, goal: "maintenance", meals: 3, snacks: 1, pantry: FAMILY,
    first: [
      "breakfast | Peanut butter banana toast | wholemeal bread 80, peanut butter 25, banana 100",
      "lunch | Egg fried rice | eggs 100, white rice 80, cooked frozen peas 60, carrot 50, soy sauce 15, olive oil 8",
      "dinner | Chicken and potatoes | chicken thigh 200, potato 300, carrot 100, garlic 5, olive oil 10",
    ],
    again: [
      "breakfast | Yoghurt and banana with toast | natural yoghurt 200, banana 100, wholemeal bread 60",
      "lunch | Chicken corn rice | chicken thigh 120, white rice 80, frozen corn kernels 60",
      "dinner | Roast chicken with potatoes | chicken thigh 220, potato 350, carrot 100, olive oil 5",
      "snack | Yoghurt with apple | natural yoghurt 150, apple 120",
    ],
  },

  // --- Exclusions -----------------------------------------------------------
  {
    name: "no lactose, 2,000 kcal, lose fat",
    kcal: 2000, kg: 74, goal: "lose_fat", meals: 3, snacks: 1, pantry: FAMILY,
    exclude_group: ["lactose"],
    first: [
      "breakfast | Peanut butter toast with banana | wholemeal bread 80, peanut butter 20, banana 100",
      "lunch | Creamy chicken pasta | chicken thigh 150, dry pasta 80, milk 100, cooked frozen peas 60",
      "dinner | Beef and potato hash | beef mince 180, potato 300, brown onion 60, olive oil 8",
      "snack | Boiled eggs | eggs 100",
    ],
    again: [
      "breakfast | Eggs on toast | eggs 100, wholemeal bread 80",
      "lunch | Chicken tomato pasta | chicken thigh 170, dry pasta 90, tinned tomatoes 200, garlic 5",
      "dinner | Beef with rice and peas | beef mince 180, white rice 80, cooked frozen peas 80, soy sauce 15",
      "snack | Apple and egg | apple 150, eggs 50",
    ],
  },
  {
    name: "no gluten, 1,800 kcal",
    kcal: 1800, kg: 66, goal: "lose_fat", meals: 3, snacks: 1,
    pantry: "salmon fillet, chicken breast, eggs, white rice, potato, quinoa, wholemeal bread, natural yoghurt, blueberries, avocado, cherry tomatoes, cucumber, green beans, lemon juice, olive oil",
    exclude_group: ["gluten"],
    first: [
      "breakfast | Blueberry yoghurt | natural yoghurt 200, blueberries 100",
      "lunch | Chicken quinoa salad | chicken breast 150, quinoa 60, cherry tomatoes 80, cucumber 60, avocado 50, olive oil 5",
      "dinner | Salmon with potatoes and beans | salmon fillet 180, potato 250, green beans 100, lemon juice 10, olive oil 5",
      "snack | Boiled egg | eggs 50",
    ],
    again: [
      "breakfast | Eggs with potato | eggs 100, potato 250, cherry tomatoes 80",
      "lunch | Chicken rice bowl | chicken breast 180, white rice 70, cucumber 80, avocado 30",
      "dinner | Salmon rice bowl | salmon fillet 140, white rice 80, cucumber 80, green beans 80",
      "snack | Yoghurt and blueberries | natural yoghurt 150, blueberries 80",
    ],
  },
  {
    name: "no nuts, no fish, 2,500 kcal, any ingredients",
    kcal: 2500, kg: 80, goal: "maintenance", meals: 3, snacks: 2, pantry: "any",
    exclude_group: ["tree_nut", "peanut", "fish", "shellfish"],
    first: [
      "breakfast | Berry yoghurt muesli | natural yoghurt 200, rolled oats 60, blueberries 80, honey 10",
      "lunch | Chicken wrap | chicken breast 130, wraps 80, avocado 50, cos lettuce 40, tomato 60",
      "dinner | Beef burrito bowl | lean beef mince 160, white rice 90, canned kidney beans 100, tomato salsa 60, cheddar cheese 25, olive oil 8",
      "snack | Hummus and carrot | hummus 50, carrot 100",
      "snack | Banana | banana 120",
    ],
    again: [
      "breakfast | Oats with milk and banana | rolled oats 80, milk 250, banana 100",
      "lunch | Chicken avocado wrap | chicken breast 140, wraps 100, avocado 60, cheddar cheese 20",
      "dinner | Beef and bean rice bowl | lean beef mince 150, white rice 100, canned kidney beans 120, tomato salsa 60, avocado 40",
      "snack | Pita and hummus | pita bread 50, hummus 50",
      "snack | Yoghurt with honey | natural yoghurt 200, honey 15",
    ],
  },
  {
    name: "no pork, no egg, 2,200 kcal",
    kcal: 2200, kg: 77, goal: "lose_fat", meals: 3, snacks: 1,
    pantry: "lamb leg, chicken breast, couscous, pita bread, hummus, natural yoghurt, cucumber, tomato, red onion, fresh mint, lemon juice, garlic, ground cumin, dates, pistachios, olive oil, eggs, ham",
    exclude_group: ["pork", "egg"],
    first: [
      "breakfast | Yoghurt with dates and pistachios | natural yoghurt 250, dates 40, pistachios 15",
      "lunch | Chicken pita with hummus | chicken breast 150, pita bread 80, hummus 40, cucumber 50, tomato 50",
      "dinner | Cumin lamb with couscous | lamb leg 200, couscous 80, red onion 50, tomato 80, fresh mint 5, ground cumin 3, garlic 5, olive oil 10",
      "snack | Pita and hummus | pita bread 40, hummus 40",
    ],
    again: [
      "breakfast | Yoghurt with dates | natural yoghurt 300, dates 50",
      "lunch | Chicken couscous salad | chicken breast 180, couscous 80, cucumber 80, lemon juice 15, olive oil 8",
      "dinner | Lamb with mint couscous | lamb leg 200, couscous 90, fresh mint 5, cucumber 80, natural yoghurt 50",
      "snack | Pistachios and dates | pistachios 20, dates 30",
    ],
  },
  {
    name: "typed exclusions, 1,900 kcal",
    kcal: 1900, kg: 70, goal: "maintenance", meals: 3, snacks: 0, pantry: "any",
    exclude_food: ["mushroom", "coriander", "olives"],
    first: [
      "breakfast | Avocado toast with egg | sourdough bread 80, avocado 60, eggs 50",
      "lunch | Turkey salad roll | turkey breast 120, wholemeal bread 80, cos lettuce 40, tomato 60, mayonnaise 10",
      "dinner | Thai green chicken curry | chicken thigh 180, coconut milk 120, green curry paste 20, green beans 100, white rice 80, fresh coriander 5",
    ],
    again: [
      "breakfast | Berry porridge | rolled oats 70, milk 250, strawberries 100",
      "lunch | Turkey rice bowl | turkey breast 130, white rice 70, cucumber 80, avocado 40",
      "dinner | Green chicken curry | chicken thigh 170, light coconut milk 120, green curry paste 20, green beans 100, white rice 90",
    ],
  },

  // --- The "any ingredients" list -------------------------------------------
  {
    name: "any, 2,000 kcal, balanced ideas",
    kcal: 2000, kg: 75, goal: "lose_fat", meals: 3, snacks: 1, pantry: "any",
    first: [
      "breakfast | Greek-style yoghurt bowl | natural yoghurt 200, muesli 40, strawberries 100, chia seeds 5",
      "lunch | Chicken and quinoa salad | chicken breast 160, quinoa 60, cucumber 60, cherry tomatoes 80, feta 25, lemon juice 10, olive oil 8",
      "dinner | Baked salmon with sweet potato | salmon fillet 160, sweet potato 250, broccoli 120, olive oil 5, garlic 4",
      "snack | Apple and almonds | apple 150, almonds 20",
    ],
    again: [
      "breakfast | Protein porridge | rolled oats 60, skim milk 250, whey protein powder 20, banana 80",
      "lunch | Chicken rice salad | chicken breast 180, brown rice 70, cucumber 60, cherry tomatoes 80, olive oil 5",
      "dinner | Barramundi with potatoes | barramundi fillet 200, potato 300, broccoli 120, olive oil 8",
      "snack | Cottage cheese and pear | cottage cheese 120, pear 150",
    ],
  },
  {
    name: "any, 1,300 kcal, lose fat",
    kcal: 1300, kg: 56, goal: "lose_fat", meals: 3, snacks: 0, pantry: "any",
    first: [
      "breakfast | Spinach omelette | eggs 100, baby spinach 40, feta 20, olive oil 5",
      "lunch | Tuna salad wrap | canned tuna in springwater 95, wraps 60, cos lettuce 40, cucumber 50, mayonnaise 10",
      "dinner | Prawn stir-fry with rice | prawns 180, white rice 60, snow peas 80, red capsicum 60, garlic 4, soy sauce 15, sesame oil 5",
    ],
    again: [
      "breakfast | Yoghurt with berries | natural yoghurt 200, blueberries 80, rolled oats 20",
      "lunch | Tuna rice salad | canned tuna in springwater 120, brown rice 50, cucumber 60, cherry tomatoes 60, olive oil 5",
      "dinner | Garlic prawns with rice | prawns 200, white rice 70, bok choy 100, garlic 5, olive oil 5",
    ],
  },
  {
    name: "any, 3,000 kcal, recomposition",
    kcal: 3000, kg: 90, goal: "recomposition", meals: 3, snacks: 3, pantry: "any",
    first: [
      "breakfast | Scrambled eggs with toast and avocado | eggs 150, sourdough bread 100, avocado 60, butter 5",
      "lunch | Beef noodle stir-fry | beef stir-fry strips 180, cooked egg noodles 250, red capsicum 80, broccoli 80, soy sauce 15, vegetable oil 10",
      "dinner | Chicken burrito bowl | chicken thigh 220, brown rice 110, canned kidney beans 100, tomato salsa 60, avocado 50",
      "snack | Protein smoothie | whey protein powder 30, milk 300, banana 120",
      "snack | Cottage cheese on toast | cottage cheese 100, multigrain bread 50",
      "snack | Trail mix | almonds 20, sultanas 20",
    ],
    again: [
      "breakfast | Banana protein oats | rolled oats 100, skim milk 300, banana 120, whey protein powder 30",
      "lunch | Beef soba bowl | beef stir-fry strips 200, dry soba noodles 100, broccoli 100, soy sauce 15, sesame oil 5",
      "dinner | Chicken rice bowl | chicken breast 250, brown rice 120, canned kidney beans 100, tomato salsa 80, avocado 40",
      "snack | Tuna on toast | canned tuna in springwater 95, multigrain bread 60",
      "snack | Yoghurt with honey | natural yoghurt 200, honey 15",
      "snack | Banana | banana 120",
    ],
  },
  {
    name: "any, 1,500 kcal, two meals and two snacks",
    kcal: 1500, kg: 62, goal: "lose_fat", meals: 2, snacks: 2, pantry: "any",
    first: [
      "lunch | Chicken Caesar-style salad | chicken breast 150, cos lettuce 100, parmesan 15, sourdough bread 40, mayonnaise 15",
      "dinner | Snapper tacos | snapper fillet 180, corn tortillas 75, cabbage 60, lime juice 10, sour cream 20, avocado 40",
      "snack | Yoghurt and raspberries | natural yoghurt 150, raspberries 80",
      "snack | Boiled egg | eggs 50",
    ],
    again: [
      "lunch | Chicken and bean salad | chicken breast 150, canned chickpeas 120, cos lettuce 60, tomato 80, olive oil 5",
      "dinner | Fish tacos | snapper fillet 200, corn tortillas 100, cabbage 60, lime juice 10, avocado 30",
      "snack | Banana and yoghurt | banana 100, natural yoghurt 100",
      "snack | Cottage cheese and strawberries | cottage cheese 100, strawberries 100",
    ],
  },
  {
    name: "any, 2,200 kcal, Italian day",
    kcal: 2200, kg: 72, goal: "maintenance", meals: 3, snacks: 0, pantry: "any",
    first: [
      "breakfast | Ricotta and honey toast | sourdough bread 90, ricotta 80, honey 15, strawberries 80",
      "lunch | Caprese pasta salad | dry pasta 80, bocconcini 80, cherry tomatoes 120, fresh basil 5, olive oil 15",
      "dinner | Chicken pesto pasta | chicken breast 150, dry pasta 90, basil pesto 40, baby spinach 40, parmesan 15",
    ],
    again: [
      "breakfast | Eggs on toast with tomato | eggs 100, sourdough bread 90, tomato 80",
      "lunch | Tuna pasta salad | canned tuna in springwater 95, dry pasta 90, cherry tomatoes 100, olive oil 8",
      "dinner | Chicken tomato pasta | chicken breast 180, dry pasta 100, tomato passata 150, parmesan 15, garlic 4, olive oil 8",
    ],
  },
  {
    name: "any, 1,800 kcal, Asian day with sauces",
    kcal: 1800, kg: 68, goal: "lose_fat", meals: 3, snacks: 1, pantry: "any",
    first: [
      "breakfast | Miso-style tofu and rice | firm tofu 120, white rice 50, spring onion 10, soybean paste 10",
      "lunch | Rice paper rolls with prawns | prawns 120, soaked rice paper wrappers 80, cucumber 50, carrot 50, fresh mint 5, hoisin sauce 20",
      "dinner | Chicken noodle stir-fry | chicken breast 180, cooked rice noodles 200, bok choy 100, oyster sauce 20, garlic 5, ginger 5, vegetable oil 8",
      "snack | Mango | mango 150",
    ],
    again: [
      "breakfast | Egg and tofu rice | eggs 100, firm tofu 80, white rice 50, soy sauce 10",
      "lunch | Prawn noodle salad | prawns 150, cooked rice noodles 150, cucumber 60, peanuts 15, lime juice 15, fish sauce 5",
      "dinner | Chicken and cashew stir-fry | chicken breast 180, white rice 70, red capsicum 80, cashews 20, soy sauce 15, vegetable oil 5",
      "snack | Edamame-style tofu bites | firm tofu 100, soy sauce 5",
    ],
  },
  {
    name: "any, 2,400 kcal, big fatty dinner",
    kcal: 2400, kg: 84, goal: "lose_fat", meals: 3, snacks: 1, pantry: "any",
    first: [
      "breakfast | Banana pancakes | self-raising flour 60, eggs 50, milk 100, banana 100, maple syrup 20, butter 10",
      "lunch | Halloumi and vegetable wrap | halloumi 70, wraps 80, zucchini 80, red capsicum 60, hummus 30",
      "dinner | Crispy pork belly with rice | pork belly 200, white rice 80, bok choy 100, hoisin sauce 20, garlic 5",
      "snack | Chocolate and strawberries | dark chocolate 20, strawberries 100",
    ],
    again: [
      "breakfast | Egg and ham muffin | eggs 100, ham 50, english muffins 65",
      "lunch | Chicken salad wrap | chicken breast 160, wraps 80, cos lettuce 40, tomato 60, hummus 30",
      "dinner | Pork fillet with rice | pork fillet 220, white rice 90, bok choy 120, hoisin sauce 20, vegetable oil 8",
      "snack | Yoghurt and strawberries | natural yoghurt 200, strawberries 100",
    ],
  },
  {
    name: "any, custom low-carb macros, 2,000 kcal",
    kcal: 2000, kg: 80, goal: "maintenance", macros: [150, 100, 125], meals: 3, snacks: 1, pantry: "any",
    first: [
      "breakfast | Bacon and eggs with avocado | bacon 50, eggs 100, avocado 60, tomato 80",
      "lunch | Salmon salad | salmon fillet 150, cos lettuce 60, cucumber 60, feta 30, olive oil 12, quinoa 40",
      "dinner | Steak with potatoes | beef rump steak 200, potato 250, green beans 100, butter 10",
      "snack | Walnuts and blueberries | walnuts 20, blueberries 80",
    ],
    again: [
      "breakfast | Feta omelette with toast | eggs 150, feta 30, wholemeal bread 40, olive oil 5",
      "lunch | Chicken avocado salad | chicken breast 150, avocado 80, quinoa 50, olive oil 10",
      "dinner | Lamb with sweet potato | lamb steak 200, sweet potato 250, baby spinach 50, olive oil 12",
      "snack | Yoghurt and almonds | natural yoghurt 150, almonds 20",
    ],
  },
  {
    name: "any, custom high-carb macros, 2,600 kcal",
    kcal: 2600, kg: 72, goal: "maintenance", macros: [120, 60, 395], meals: 3, snacks: 2, pantry: "any",
    first: [
      "breakfast | Banana honey porridge | rolled oats 90, milk 250, banana 120, honey 20",
      "lunch | Bean and rice burrito | white rice 80, canned kidney beans 150, wraps 80, tomato salsa 50, cheddar cheese 25",
      "dinner | Chicken pasta | chicken breast 150, dry pasta 120, tomato passata 200, olive oil 10, parmesan 10",
      "snack | Dates and apple | dates 40, apple 150",
      "snack | Toast with honey | white bread 60, honey 15",
    ],
    again: [
      "breakfast | Weet-bix with banana | weet-bix 60, skim milk 300, banana 120, honey 15",
      "lunch | Chicken rice bowl | chicken breast 120, white rice 120, frozen corn kernels 80, tomato salsa 60",
      "dinner | Prawn tomato pasta | prawns 150, dry pasta 140, tomato passata 200, olive oil 10",
      "snack | Banana and yoghurt | banana 120, natural yoghurt 150",
      "snack | Pear and crackers of bread | pear 150, white bread 50",
    ],
  },
  {
    name: "any, one meal a day, 1,700 kcal",
    kcal: 1700, kg: 64, goal: "maintenance", meals: 1, snacks: 1, pantry: "any",
    first: [
      "dinner | Lamb and couscous bowl | lamb steak 250, couscous 120, zucchini 150, feta 40, hummus 50, olive oil 15",
      "snack | Yoghurt with honey and walnuts | natural yoghurt 200, honey 20, walnuts 15",
    ],
    again: [
      "dinner | Chicken and couscous bowl | chicken thigh 280, couscous 160, zucchini 150, canned chickpeas 150, olive oil 15",
      "snack | Banana yoghurt | natural yoghurt 200, banana 150",
    ],
  },

  // --- Pantries that can't reach the target ----------------------------------
  {
    name: "no protein source, 2,000 kcal, lose fat",
    kcal: 2000, kg: 80, goal: "lose_fat", meals: 3, snacks: 0, reachable: false,
    pantry: "white rice, potato, carrot, apple, banana, honey, olive oil",
    first: [
      "breakfast | Banana with honey | banana 250, honey 40, apple 200",
      "lunch | Potato and carrot | potato 500, carrot 150, olive oil 15",
      "dinner | Carrot rice | white rice 150, carrot 150, olive oil 15",
    ],
    again: [
      "breakfast | Apple and banana bowl | banana 300, apple 250, honey 20",
      "lunch | Roast potatoes | potato 600, olive oil 15",
      "dinner | Rice with carrot | white rice 160, carrot 100, olive oil 15",
    ],
  },
  {
    name: "no fat source, 1,900 kcal, lose fat",
    kcal: 1900, kg: 70, goal: "lose_fat", meals: 3, snacks: 0, reachable: false,
    pantry: "chicken breast, egg whites, white rice, broccoli, banana, potato, skim milk",
    first: [
      "breakfast | Banana egg white scramble | egg whites 200, banana 200, skim milk 200",
      "lunch | Chicken and rice | chicken breast 180, white rice 100, broccoli 100",
      "dinner | Chicken and potato | chicken breast 220, potato 450, broccoli 150",
    ],
    again: [
      "breakfast | Banana smoothie | banana 250, skim milk 400",
      "lunch | Chicken rice bowl | chicken breast 150, white rice 110, broccoli 100",
      "dinner | Chicken with potatoes | chicken breast 180, potato 500, broccoli 100",
    ],
  },
  {
    name: "no carb source, 1,800 kcal",
    kcal: 1800, kg: 66, goal: "maintenance", meals: 3, snacks: 0, reachable: false,
    pantry: "beef mince, eggs, cheddar cheese, baby spinach, mushrooms, olive oil, chicken thigh",
    first: [
      "breakfast | Cheese omelette | eggs 150, cheddar cheese 40, olive oil 5",
      "lunch | Chicken and mushrooms | chicken thigh 250, mushrooms 150, olive oil 10",
      "dinner | Beef and spinach | beef mince 250, baby spinach 100, cheddar cheese 30",
    ],
    again: [
      "breakfast | Mushroom omelette | eggs 150, mushrooms 100, cheddar cheese 30",
      "lunch | Chicken with spinach | chicken thigh 280, baby spinach 100, olive oil 8",
      "dinner | Beef and mushrooms | beef mince 280, mushrooms 150, olive oil 8",
    ],
  },
  {
    name: "only fatty meat and bread, 1,600 kcal, lose fat",
    kcal: 1600, kg: 75, goal: "lose_fat", meals: 3, snacks: 0, reachable: false,
    pantry: "pork belly, beef sausages, bacon, white bread, butter, potato",
    first: [
      "breakfast | Bacon on toast | bacon 60, white bread 70, butter 5",
      "lunch | Sausage sandwich | beef sausages 120, white bread 80",
      "dinner | Pork belly and potatoes | pork belly 150, potato 250",
    ],
    again: [
      "breakfast | Toast with bacon | bacon 70, white bread 70",
      "lunch | Sausage and potato | beef sausages 130, potato 250",
      "dinner | Pork with potatoes | pork belly 130, potato 300",
    ],
  },
];
