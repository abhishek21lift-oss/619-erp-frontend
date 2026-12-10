// The arithmetic the Add Meal picker shows while a meal is being built.
//
// The server recomputes every saved line from the reference row; this copy is
// only for the running total the trainer sees. Keep the two rules identical:
// g/ml scale by `serving_grams`, every other unit is countable.

import type { FoodRef } from '@/lib/api';

export type FoodLineDraft = { food: FoodRef; quantity: string };

export type FoodLineMacros = {
  quantity: number;
  unit: string;
  grams: number;
  calories: number;
  protein_g: number | null;
  carbs_g: number | null;
  fats_g: number | null;
  fiber_g: number | null;
};

const isMeasured = (unit: string) => unit === 'g' || unit === 'ml';

/** What the quantity box starts at: 100 g of paneer, 1 roti. */
export function defaultQuantity(food: FoodRef): string {
  return isMeasured(food.serving_unit) ? String(food.serving_grams) : '1';
}

/** “100 g” / “1 katori” — the amount the macros on the row are quoted for. */
export function servingLabel(food: FoodRef): string {
  return isMeasured(food.serving_unit)
    ? `${food.serving_grams} ${food.serving_unit}`
    : `1 ${food.serving_unit}`;
}

export function foodLineMacros(food: FoodRef, quantity: string | number): FoodLineMacros | null {
  const qty = Number(quantity);
  const gramsPer = Number(food.serving_grams);
  if (!Number.isFinite(qty) || qty <= 0 || !(gramsPer > 0)) return null;

  const scale = isMeasured(food.serving_unit) ? qty / gramsPer : qty;
  const scaled = (v: number | null) => (v == null ? null : v * scale);

  return {
    quantity: qty,
    unit: food.serving_unit,
    grams: isMeasured(food.serving_unit) ? qty : qty * gramsPer,
    calories: food.calories * scale,
    protein_g: scaled(food.protein_g),
    carbs_g: scaled(food.carbs_g),
    fats_g: scaled(food.fats_g),
    fiber_g: scaled(food.fiber_g),
  };
}

type Totals = {
  calories: number;
  protein_g: number | null;
  carbs_g: number | null;
  fats_g: number | null;
};

export function sumFoodLines(lines: FoodLineDraft[]): Totals {
  const total: Totals = { calories: 0, protein_g: 0, carbs_g: 0, fats_g: 0 };
  for (const line of lines) {
    const macros = foodLineMacros(line.food, line.quantity);
    if (!macros) continue;
    total.calories += macros.calories;
    // One unmeasured macro makes the total unknown, not zero: a meal saved as
    // 0 g protein is a fact the plan later counts against the client.
    for (const field of ['protein_g', 'carbs_g', 'fats_g'] as const) {
      const current = total[field];
      const value = macros[field];
      total[field] = current == null || value == null ? null : current + value;
    }
  }
  return total;
}

/** The string a NumberField holds; one decimal at most, no trailing `.0`. */
export const formNumber = (n: number) => String(Math.round(n * 10) / 10);
