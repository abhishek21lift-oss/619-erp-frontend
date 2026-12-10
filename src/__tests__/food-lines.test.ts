import { describe, expect, it } from 'vitest';
import { defaultQuantity, foodLineMacros, servingLabel, sumFoodLines, formNumber } from '../lib/food-lines';
import type { FoodRef } from '../lib/api';

const food = (over: Partial<FoodRef> = {}): FoodRef => ({
  id: 'food-paneer', organization_id: null, name: 'Paneer (raw)', category: 'dairy',
  source: 'curated', serving_unit: 'g', serving_grams: 100,
  calories: 265, protein_g: 18, carbs_g: 4, fats_g: 20, fiber_g: 0, ...over,
});

describe('the picker total matches the server rule', () => {
  it('scales a measured food by grams', () => {
    expect(foodLineMacros(food(), '150')).toMatchObject({
      grams: 150, calories: 397.5, protein_g: 27, carbs_g: 6, fats_g: 30,
    });
  });

  it('scales a countable food by pieces', () => {
    const roti = food({
      name: 'Roti', serving_unit: 'piece', serving_grams: 40,
      calories: 120, protein_g: 3.5, carbs_g: 24, fats_g: 1.2,
    });
    expect(foodLineMacros(roti, '2')).toMatchObject({
      grams: 80, calories: 240, protein_g: 7,
    });
  });

  it('skips a blank or zero quantity in the total', () => {
    const total = sumFoodLines([
      { food: food(), quantity: '150' },
      { food: food(), quantity: '' },
    ]);
    expect(total.calories).toBe(397.5);
    expect(total.protein_g).toBe(27);
  });

  it('keeps a macro unknown when any line has no value for it', () => {
    const total = sumFoodLines([
      { food: food(), quantity: '100' },
      { food: food({ id: 'food-b', protein_g: null }), quantity: '100' },
    ]);
    expect(total.protein_g).toBeNull();
    // The measured macros still total.
    expect(total.carbs_g).toBe(8);
  });
});

describe('quantity defaults', () => {
  it('starts a measured food at its reference grams', () => {
    expect(defaultQuantity(food())).toBe('100');
  });

  it('starts a countable food at one', () => {
    expect(defaultQuantity(food({ serving_unit: 'katori', serving_grams: 150 }))).toBe('1');
  });
});

describe('the serving label', () => {
  it('quotes the reference amount for a measured food', () => {
    expect(servingLabel(food())).toBe('100 g');
  });

  it('quotes one unit for a countable food', () => {
    expect(servingLabel(food({ serving_unit: 'piece', serving_grams: 40 }))).toBe('1 piece');
  });
});

describe('the form value', () => {
  it('keeps at most one decimal and drops a trailing .0', () => {
    expect(formNumber(27)).toBe('27');
    expect(formNumber(27.04)).toBe('27');
    expect(formNumber(27.06)).toBe('27.1');
  });
});
