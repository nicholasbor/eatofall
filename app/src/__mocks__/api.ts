// The stand-in for src/api.ts in tests: jest.mock('../api') swaps it in. Every
// function is a fake that a test gives its answers to, so nothing touches the
// network. ApiError is the real one.

import { jest } from '@jest/globals';

import type * as Api from '../api';

const real = jest.requireActual<typeof Api>('../api');
export const ApiError = real.ApiError;
export const MAX_IDEAS_LENGTH = real.MAX_IDEAS_LENGTH;

export const signIn = jest.fn<typeof Api.signIn>();
export const signOut = jest.fn<typeof Api.signOut>();
export const onUserChange = jest.fn<typeof Api.onUserChange>();
export const getAccount = jest.fn<typeof Api.getAccount>();
export const saveProfile = jest.fn<typeof Api.saveProfile>();
export const getWeights = jest.fn<typeof Api.getWeights>();
export const logWeight = jest.fn<typeof Api.logWeight>();
export const saveSettings = jest.fn<typeof Api.saveSettings>();
export const savePreferences = jest.fn<typeof Api.savePreferences>();
export const searchFoods = jest.fn<typeof Api.searchFoods>();
export const checkExclusion = jest.fn<typeof Api.checkExclusion>();
export const findByBarcode = jest.fn<typeof Api.findByBarcode>();
export const getPantry = jest.fn<typeof Api.getPantry>();
export const addPantryItem = jest.fn<typeof Api.addPantryItem>();
export const removePantryItem = jest.fn<typeof Api.removePantryItem>();
export const getMealPlan = jest.fn<typeof Api.getMealPlan>();
export const generateMeals = jest.fn<typeof Api.generateMeals>();
export const getBatches = jest.fn<typeof Api.getBatches>();
export const createBatch = jest.fn<typeof Api.createBatch>();
export const deleteBatch = jest.fn<typeof Api.deleteBatch>();
export const getSavedRecipes = jest.fn<typeof Api.getSavedRecipes>();
export const getRecipe = jest.fn<typeof Api.getRecipe>();
export const markRecipe = jest.fn<typeof Api.markRecipe>();
