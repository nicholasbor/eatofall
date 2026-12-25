// The only backend client in the app (CLAUDE.md rule 3).
// Every call to the backend, and every Supabase SDK import, lives in this file.
// Supabase is used here for signing in; everything else is a plain HTTP call
// to our own endpoints, so moving to another backend only changes this file.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState } from 'react-native';

import type { Macros } from './logic/macros';
import type { Profile } from './logic/profile';
import type { IsoDate, TargetError } from './logic/target';
import type { UnitSystem } from './logic/units';

// ---------------------------------------------------------------------------
// What the endpoints send and receive
// ---------------------------------------------------------------------------

export interface Settings {
  meals_per_day: number;
  snacks_per_day: number;
}

export interface Preferences {
  cuisine_like: string[];
  cuisine_dislike: string[];
  exclude_food: string[];
  exclude_group: string[];
}

export interface Account {
  /** null until the user has filled in their profile. */
  profile: Profile | null;
  settings: Settings;
  preferences: Preferences;
}

export interface FoodSuggestion {
  food_id: number;
  /** The everyday name, e.g. "rolled oats". */
  name: string;
  /** The full name in the nutrition database. */
  food_name: string;
  /** A supermarket product from Open Food Facts, rather than a plain food. */
  packaged: boolean;
  kcal_per_100g: number;
}

export interface PantryItem {
  pantry_item_id: number;
  food_id: number;
  name: string;
  added_on: IsoDate;
}

export type Nutrition = Macros & { kcal: number };

export interface Recipe {
  recipe_id: number;
  name: string;
  cuisine: string | null;
  servings: number;
  /** Grams are for the whole recipe (all servings). */
  ingredients: { name: string; food_id: number; food_name: string; grams: number }[];
  steps: string[];
  prep_minutes: number | null;
  /** Per serving. */
  nutrition: Nutrition;
  liked: boolean;
  saved: boolean;
}

export type Slot = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export interface MealPlan {
  plan_id: number;
  plan_date: IsoDate;
  target: Nutrition;
  totals: Nutrition;
  meals: {
    slot: Slot;
    position: number;
    recipe: Recipe;
    /** Set when the meal is a portion of a batch, which can't be swapped. */
    batch?: { batch_id: number; cooked_on: IsoDate } | null;
  }[];
}

/** One recipe cooked once, with its portions set aside for chosen days and meals. */
export interface Batch {
  batch_id: number;
  cooked_on: IsoDate;
  recipe: Recipe;
  portions: { eat_on: IsoDate; slot: Slot; position: number }[];
}

/** A pantry item that was left out of a generated day, and why. */
export interface Flag {
  name: string;
  reason: 'no_match' | 'excluded';
  detail: string;
}

/** Any failed call. `message` is safe to show to the user. */
export class ApiError extends Error {
  constructor(
    /** e.g. 'network', 'signed_out', 'rate_limited', 'target_blocked', 'pantry_short' */
    readonly code: string,
    message: string,
    readonly targetErrors: TargetError[] = [],
    /** Pantry items that couldn't be used, when meals couldn't be planned. */
    readonly flags: Flag[] = [],
  ) {
    super(message);
  }
}

// ---------------------------------------------------------------------------
// Signing in
// ---------------------------------------------------------------------------

// Expo swaps these in when the app is built, so they must be written out in full.
const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

let client: SupabaseClient | null = null;

/** The Supabase client, made the first time it's needed. */
function supabase(): SupabaseClient {
  if (client) return client;
  if (!url || !key) {
    throw new Error('The Supabase settings are missing. Copy app/.env.example to app/.env and restart Expo.');
  }
  client = createClient(url, key, {
    auth: { storage: AsyncStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
  });
  // Only renew the sign-in while the app is open on screen
  const { auth } = client;
  AppState.addEventListener('change', (state) => {
    if (state === 'active') void auth.startAutoRefresh();
    else void auth.stopAutoRefresh();
  });
  return client;
}

export async function signIn(email: string, password: string): Promise<void> {
  const { error } = await supabase().auth.signInWithPassword({ email: email.trim(), password });
  if (!error) return;
  if (error.code === 'invalid_credentials') {
    throw new ApiError('invalid_credentials', 'That email and password don’t match. Check them and try again.');
  }
  if (error.name === 'AuthRetryableFetchError') throw networkError();
  throw new ApiError('sign_in_failed', 'Couldn’t sign you in. Please try again.');
}

/** Signs out on this phone only, so other devices stay signed in. */
export async function signOut(): Promise<void> {
  await supabase().auth.signOut({ scope: 'local' });
}

/**
 * Calls `listener` with the signed-in user's id (or null) now, and again
 * whenever that changes. Returns a function that stops listening.
 */
export function onUserChange(listener: (userId: string | null) => void): () => void {
  const { data } = supabase().auth.onAuthStateChange((_event, session) => listener(session?.user.id ?? null));
  return () => data.subscription.unsubscribe();
}

// ---------------------------------------------------------------------------
// Calling our endpoints
// ---------------------------------------------------------------------------

function networkError(): ApiError {
  return new ApiError('network', 'Can’t reach EATOFALL. Check your internet connection and try again.');
}

/** Sends one request as the signed-in user. `<T>` is the type of the answer. */
async function call<T>(method: string, path: string, body?: unknown, timeout_ms = 20_000): Promise<T> {
  const { data } = await supabase().auth.getSession();
  if (!data.session) throw new ApiError('signed_out', 'Please sign in again.');

  // Gives up if the backend takes too long, instead of waiting forever
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), timeout_ms);
  let status: number;
  let answer: unknown;
  try {
    const response = await fetch(`${url}/functions/v1${path}`, {
      method,
      headers: {
        apikey: key as string,
        Authorization: `Bearer ${data.session.access_token}`,
        'Content-Type': 'application/json',
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: abort.signal,
    });
    status = response.status;
    answer = await response.json().catch(() => null);
  } catch {
    throw networkError();
  } finally {
    clearTimeout(timer);
  }

  if (status >= 200 && status < 300) return answer as T;

  const problem = (answer ?? {}) as { error?: string; message?: string; errors?: TargetError[]; flags?: Flag[] };
  if (status === 401) throw new ApiError('signed_out', 'Please sign in again.');
  if (status === 429) {
    throw new ApiError('rate_limited', 'You’ve reached today’s limit of 10 generated days. Try again tomorrow.');
  }
  throw new ApiError(
    problem.error ?? 'server_error',
    // Our endpoints write their messages for the user; anything else gets a general one
    (status < 500 && problem.message) || 'Something went wrong. Please try again.',
    problem.errors,
    problem.flags,
  );
}

export const getAccount = () => call<Account>('GET', '/app-api/account');

/** Refused with 'target_blocked' if the goal is unsafe. */
export const saveProfile = (profile: Profile, today: IsoDate) =>
  call<Account>('PUT', '/app-api/profile', { profile, today });

/** One weigh-in. */
export interface WeighIn {
  logged_on: IsoDate;
  weight_kg: number;
}

/** Newest first. */
export const getWeights = () => call<WeighIn[]>('GET', '/app-api/weights');

/** Always saved, even when the goal is no longer safe at this weight. */
export const logWeight = (weight_kg: number, today: IsoDate) =>
  call<{ account: Account; weights: WeighIn[] }>('POST', '/app-api/weights', { weight_kg, today });

export const saveSettings = (settings: Partial<Settings & { units: UnitSystem }>) =>
  call<Account>('PUT', '/app-api/settings', settings);

export const savePreferences = (preferences: Preferences) =>
  call<Account>('PUT', '/app-api/preferences', preferences);

export const searchFoods = (query: string) =>
  call<FoodSuggestion[]>('GET', `/app-api/foods?q=${encodeURIComponent(query)}`);

export interface ExclusionCheck {
  /** False when no food has this name, so nothing would be left out. */
  matches: boolean;
  /** Close spellings, best first. */
  suggestions: string[];
}

/** Checks a food the user wants left out, so a typo isn't saved without a word. */
export const checkExclusion = (food: string) =>
  call<ExclusionCheck>('GET', `/app-api/foods?exclude=${encodeURIComponent(food)}`);

/** The packaged product with this barcode, or null if we don't have it. */
export const findByBarcode = async (barcode: string): Promise<FoodSuggestion | null> =>
  (await call<FoodSuggestion[]>('GET', `/app-api/foods?barcode=${encodeURIComponent(barcode)}`))[0] ?? null;

export const getPantry = () => call<PantryItem[]>('GET', '/app-api/pantry');

export const addPantryItem = (food_id: number, name: string) =>
  call<PantryItem[]>('POST', '/app-api/pantry', { food_id, name });

export const removePantryItem = (pantry_item_id: number) =>
  call<PantryItem[]>('DELETE', `/app-api/pantry/${pantry_item_id}`);

/** The current plan for a day, or null if there isn't one yet. */
export const getMealPlan = (date: IsoDate) => call<MealPlan | null>('GET', `/app-api/plans/${date}`);

/** Cook from the user's pantry, or from any common supermarket ingredient. */
export type MealSource = 'pantry' | 'any';

export interface MealWishes {
  source: MealSource;
  /** What the user feels like eating, in their own words. '' = no wishes. */
  ideas: string;
  /** Ask for lunches and dinners that store and reheat well. */
  batch_friendly: boolean;
}

/** The backend refuses longer ideas (generate-meals/request.ts). */
export const MAX_IDEAS_LENGTH = 200;

/** One meal to replace, in the plan the user is looking at. */
export interface MealSwap {
  plan_id: number;
  slot: Slot;
  position: number;
}

/**
 * Writes a new day of meals, or with `swap`, one new meal while the others
 * stay as they are. Slow: the AI usually takes 10 to 40 seconds.
 */
export const generateMeals = (plan_date: IsoDate, wishes: MealWishes, swap?: MealSwap) =>
  call<{ plan_id: number; flags: Flag[] }>('POST', '/generate-meals', { plan_date, ...wishes, swap }, 150_000);

/** Batches with a portion on or after `from`, soonest first. */
export const getBatches = (from: IsoDate) => call<Batch[]>('GET', `/app-api/batches?from=${from}`);

/** Saves a batch cooked today. Refused with 'excluded' if a food in it is now left out. */
export const createBatch = (recipe_id: number, cooked_on: IsoDate, portions: { eat_on: IsoDate; slot: Slot }[]) =>
  call<Batch[]>('POST', '/app-api/batches', { recipe_id, cooked_on, portions });

export const deleteBatch = (batch_id: number) => call<null>('DELETE', `/app-api/batches/${batch_id}`);

export const getSavedRecipes = () => call<Recipe[]>('GET', '/app-api/recipes');

export const getRecipe = (recipe_id: number) => call<Recipe>('GET', `/app-api/recipes/${recipe_id}`);

export const markRecipe = (recipe_id: number, marks: { liked: boolean; saved: boolean }) =>
  call<Recipe>('PUT', `/app-api/recipes/${recipe_id}/marks`, marks);
