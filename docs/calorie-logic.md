# Calorie and nutrition logic

The daily target starts from TDEE, is adjusted for the chosen goal (lose fat, body recomposition or maintenance), then has to pass the safe-range checks below. All of this runs in app code, never in the AI. Implement it as pure functions with unit tests.

## 1. Basal metabolic rate (Mifflin-St Jeor)

Weight `W` in kg, height `H` in cm, age `A` in years:

```
BMR = 10 × W + 6.25 × H − 5 × A + s
s = +5 (male), −161 (female)
```

## 2. Total daily energy expenditure

`TDEE = BMR × activity factor`

| Activity level | Factor |
| --- | --- |
| Sedentary (desk job, little exercise) | 1.2 |
| Lightly active (1–3 sessions a week) | 1.375 |
| Moderately active (3–5 sessions a week) | 1.55 |
| Very active (6–7 sessions a week) | 1.725 |

## 3. Deficit from the goal

About 7,700 kcal per kg of body fat:

```
required daily deficit = (W_now − W_goal) × 7700 ÷ days until goal date
```

Daily target = TDEE − required daily deficit.

"Days until goal date" is counted from the day the current weight was measured, not from today. That keeps the target steady between weigh-ins. Counted from today, the deficit would grow a little every day, and a goal set at the earliest safe date would be blocked the next morning. The goal date must still be after today.

## 4. Goal types

| Goal | Daily target | Expected change |
| --- | --- | --- |
| Lose fat | TDEE − a deficit sized to the goal weight and date | 0.5–1 kg a week |
| Body recomposition | 5–15% below TDEE, with a high protein target | Slow weight change; needs resistance training |
| Maintenance | TDEE ± 5% | Weight stays stable |

## 5. Safe calorie range

Every target has to sit between a per-user floor and ceiling:

```
floor       = max(BMR, 1200 if female else 1500)
max deficit = min(0.25 × TDEE, 1000, 11 × W, TDEE − floor)
ceiling     = TDEE × 1.05   (recomposition and maintenance)
```

- 25% of TDEE keeps the deficit moderate for smaller people
- 1,000 kcal a day is about 0.9 kg of fat a week, the top of the 0.5–1 kg safe range (healthdirect: https://healthdirect.gov.au/healthy-living/food-and-nutrition/weight-loss-and-dieting)
- 11 × W kcal caps loss at about 1% of body weight a week (0.01 × W × 7,700 ÷ 7)
- TDEE − floor stops the target dropping below the floor
- 1,200 and 1,500 kcal are commonly used minimums for diets without medical supervision; BMR as a floor is deliberately conservative

## 6. Validation rules (block, not just warn)

1. Age must be 18 or over: the formulas and BMI ranges are for adults.
2. Goal weight must give a BMI of at least 18.5, the bottom of the healthy range (Department of Health: https://health.gov.au/topics/overweight-and-obesity/bmi-and-waist): `goal weight ≥ 18.5 × height_m²`.
3. If the required deficit is larger than the max deficit, the goal date is rejected and the app offers the earliest safe date: `(W_now − W_goal) × 7700 ÷ max deficit` days from today.
4. A custom calorie target can only be saved if it is between the floor and the ceiling.
5. A standing note: general guidance only; see a doctor if pregnant, breastfeeding or managing a medical condition.
6. Someone whose BMI is already under 18.5 gets no deficit at all: the max deficit is 0, so no target (custom macros included) can be below TDEE, and Lose fat and Body recomposition are blocked. Maintenance is allowed.

## Worked example (use as a unit test)

Male, 30, 180 cm, 80 kg, moderately active.

| Step | Result |
| --- | --- |
| BMR | 10 × 80 + 6.25 × 180 − 5 × 30 + 5 = 1,780 kcal |
| TDEE | 1,780 × 1.55 = 2,759 kcal |
| Floor | max(1,780, 1,500) = 1,780 kcal |
| Max deficit | min(690, 1,000, 880, 979) = 690 kcal |
| Goal: 75 kg in 4 weeks | Needs a 1,375 kcal/day deficit → rejected |
| Earliest safe date | 38,500 ÷ 690 ≈ 56 days (8 weeks) at 2,069 kcal/day |
| Body recomposition | 2,345–2,621 kcal/day |
| Maintenance | 2,621–2,897 kcal/day |

## 7. Macros

- **Default split by goal:** protein about 1.6–2.2 g per kg of body weight (recomposition uses the top of the range), fat about 25–30% of calories, carbs the remainder.
- **Custom macros:** the user can set protein, fat and carbs in grams or as a % of calories. `4 × protein + 4 × carbs + 9 × fat` must equal the daily calorie target within ±5%. When protein or fat changes, the app adjusts carbs to keep the total.
- **Soft warnings (not blocks):** protein below 0.8 g per kg, or fat below 20% of calories.
- **Meal generation:** calories and each macro must be within ±5% (hard), and a day can never be below the lowest safe target (TDEE − max deficit); the code aims for about 1% on the macros.

## Units

Store everything in metric. Conversions for display: 1 lb = 0.45359237 kg, 1 in = 2.54 cm, 1 oz = 28.3495 g.
