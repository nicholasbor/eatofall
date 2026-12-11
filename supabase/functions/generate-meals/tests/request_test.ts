import { assert, assertEquals } from "@std/assert";
import { GenerateMealsRequest } from "../request.ts";

const VALID = {
  plan_date: "2026-12-12",
  target: { kcal: 2000, protein_g: 150, fat_g: 60, carbs_g: 215 }, // 600 + 540 + 860 = 2000
  meals_per_day: 3,
  snacks_per_day: 1,
  pantry: ["rolled oats", "banana"],
};

Deno.test("a valid request passes, and preferences default to empty", () => {
  const r = GenerateMealsRequest.safeParse(VALID);
  assert(r.success);
  assertEquals(r.data.preferences.exclude_group, []);
});

Deno.test("calories below the 1,200 kcal floor are refused", () => {
  const r = GenerateMealsRequest.safeParse({
    ...VALID,
    target: { kcal: 1000, protein_g: 75, fat_g: 30, carbs_g: 107.5 },
  });
  assertEquals(r.success, false);
});

Deno.test("macros that don't add up to the calories are refused", () => {
  const r = GenerateMealsRequest.safeParse({ ...VALID, target: { ...VALID.target, carbs_g: 400 } });
  assertEquals(r.success, false);
});

Deno.test("bad dates, slots, pantry and food groups are refused", () => {
  const bad = [
    { ...VALID, plan_date: "12/12/2026" },
    { ...VALID, meals_per_day: 0 },
    { ...VALID, snacks_per_day: 4 },
    { ...VALID, pantry: [] },
    { ...VALID, pantry: ["  "] },
    { ...VALID, preferences: { exclude_group: ["chocolate"] } },
  ];
  for (const b of bad) assertEquals(GenerateMealsRequest.safeParse(b).success, false, JSON.stringify(b));
});
