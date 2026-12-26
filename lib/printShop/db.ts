"use client";
/* Bàn in — đọc / ghi dữ liệu. Web: Supabase (dbRemote, chỉ admin) · App Windows (NEXT_PUBLIC_DESKTOP=1): trên máy (localDb). */
import * as R from "./dbRemote";
import * as L from "./localDb";
import { DESKTOP } from "./desktop";

const M = DESKTOP ? L : R;
export const MIGRATE = R.MIGRATE;
export const listBatches = M.listBatches, getBatch = M.getBatch, createBatch = M.createBatch, patchBatch = M.patchBatch, deleteBatch = M.deleteBatch, saveProgress = M.saveProgress;
export const listOrders = M.listOrders, insertOrders = M.insertOrders, patchOrder = M.patchOrder, patchOrders = M.patchOrders, deleteOrder = M.deleteOrder;
export const listItems = M.listItems, upsertItem = M.upsertItem, patchItemAdj = M.patchItemAdj, deleteItem = M.deleteItem;
export const listRules = M.listRules, insertRule = M.insertRule, patchRule = M.patchRule, deleteRule = M.deleteRule;
export const listAddons = M.listAddons, upsertAddon = M.upsertAddon, deleteAddon = M.deleteAddon;
