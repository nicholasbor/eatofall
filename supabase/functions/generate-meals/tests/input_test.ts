import { assert, assertEquals } from "@std/assert";
import { isUsersToday } from "../../_shared/today.ts";
import { type Account, buildInput, type PantryItem } from "../input.ts";
import { NO_PREFS } from "./fixtures.ts";

const TODAY = "2026-12-22";
const ACCOUNT: Account = {
  profile: {
    units: "metric",
    sex: "male",
    birth_date: "1996-01-01",
    height_cm: 180,
    weight_kg: 80,
    weighed_on: TODAY,
    activity: "moderate",
    goal: { type: "maintenance" },
  },
  settings: { meals_per_day: 3, snacks_per_day: 1 },
  preferences: { ...NO_PREFS, exclude_group: ["lactose"] },
};
const PANTRY: PantryItem[] = [{ food_id: 5, name: "brown rice" }];

Deno.test("the target is worked out from the saved profile", () => {
  const r = buildInput(ACCOUNT, PANTRY, TODAY);
  assert(r.ok);
  assertEquals(Math.round(r.request.target.kcal), 2759); // docs/calorie-logic.md, worked example
  assertEquals(r.request.pantry, ["brown rice"]);
  assertEquals(r.request.preferences.exclude_group, ["lactose"]);
});

Deno.test("no profile, a blocked goal and an empty pantry each say what to do", () => {
  const error = (a: Account, p: PantryItem[]) => {
    const r = buildInput(a, p, TODAY);
    return r.ok ? null : r.error;
  };
  assertEquals(error({ ...ACCOUNT, profile: null }, PANTRY), "no_profile");
  assertEquals(
    error({ ...ACCOUNT, profile: { ...ACCOUNT.profile!, birth_date: "2015-01-01" } }, PANTRY),
    "target_blocked",
  );
  assertEquals(error(ACCOUNT, []), "empty_pantry");
});

Deno.test("the user's date may be a day either side of the server's", () => {
  const now = new Date("2026-12-21T23:30:00Z"); // already the 22nd in Sydney
  assert(isUsersToday("2026-12-22", now));
  assert(isUsersToday("2026-12-20", now));
  assertEquals(isUsersToday("2026-12-24", now), false);
});

Deno.test("the source and ideas are passed on", () => {
  const r = buildInput(ACCOUNT, PANTRY, TODAY, { source: "any", ideas: "tacos" });
  assert(r.ok);
  assertEquals([r.request.source, r.request.ideas], ["any", "tacos"]);
});

Deno.test("the safe minimum goes with the target", () => {
  const r = buildInput(ACCOUNT, PANTRY, TODAY);
  assert(r.ok);
  assertEquals(Math.round(r.request.min_kcal), 2069); // TDEE 2,759 less the 690 maximum deficit
});
