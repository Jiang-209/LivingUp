"use client";

import Dexie, { type Table } from "dexie";
import type { LifeDay } from "./types";

class LivingUpDatabase extends Dexie {
  days!: Table<LifeDay, string>;

  constructor() {
    super("livingup");
    this.version(1).stores({
      days: "date, updatedAt",
    });
  }
}

export const db = new LivingUpDatabase();

const LOCAL_DAYS_KEY = "livingup:days:v1";
const INDEXED_DB_TIMEOUT_MS = 1200;

function withTimeout<T>(work: Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(new Error("IndexedDB timed out"));
    }, INDEXED_DB_TIMEOUT_MS);

    work
      .then((value) => resolve(value))
      .catch((error) => reject(error))
      .finally(() => window.clearTimeout(timer));
  });
}

function readLocalDays(): LifeDay[] {
  if (typeof window === "undefined") return [];

  try {
    const raw = window.localStorage.getItem(LOCAL_DAYS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalDays(days: LifeDay[]) {
  if (typeof window === "undefined") return;

  try {
    window.localStorage.setItem(LOCAL_DAYS_KEY, JSON.stringify(days));
  } catch {
    // If storage quota is unavailable, keep the in-memory UI working.
  }
}

function saveLocalDay(day: LifeDay) {
  const days = readLocalDays();
  const next = [day, ...days.filter((item) => item.date !== day.date)].sort(
    (a, b) => b.date.localeCompare(a.date),
  );
  writeLocalDays(next);
}

export async function getStoredDay(date: string): Promise<LifeDay | undefined> {
  try {
    const indexedDay = await withTimeout(db.days.get(date));
    if (indexedDay) return normalizeDay(indexedDay);
  } catch {
    // Some mobile browsers can reject IndexedDB on non-HTTPS local networks.
  }

  const localDay = readLocalDays().find((day) => day.date === date);
  return localDay ? normalizeDay(localDay) : undefined;
}

export async function getStoredDays(): Promise<LifeDay[]> {
  try {
    const rows = await withTimeout(db.days.orderBy("date").reverse().toArray());
    if (rows.length > 0) return rows.map(normalizeDay);
  } catch {
    // Fall back below.
  }

  return readLocalDays()
    .map(normalizeDay)
    .sort((a, b) => b.date.localeCompare(a.date));
}

export async function putStoredDay(day: LifeDay): Promise<void> {
  const normalizedDay = normalizeDay(day);

  saveLocalDay(normalizedDay);

  try {
    await withTimeout(db.days.put(normalizedDay));
  } catch {
    // localStorage already has the update, so the app remains usable.
  }
}

export function createEmptyDay(date: string): LifeDay {
  const now = new Date().toISOString();

  return {
    date,
    wakeTime: "",
    sleepTime: "",
    morningWeightKg: "",
    meals: {
      breakfast: { time: "", content: "" },
      lunch: { time: "", content: "" },
      dinner: { time: "", content: "" },
    },
    exercises: [],
    studies: [],
    tasks: [],
    waterCups: 0,
    waterTargetCups: 5,
    notes: "",
    updatedAt: now,
  };
}

function normalizeDay(day: Partial<LifeDay> & { date: string }): LifeDay {
  const empty = createEmptyDay(day.date);

  return {
    ...empty,
    ...day,
    morningWeightKg: day.morningWeightKg ?? "",
    meals: {
      breakfast: { ...empty.meals.breakfast, ...day.meals?.breakfast },
      lunch: { ...empty.meals.lunch, ...day.meals?.lunch },
      dinner: { ...empty.meals.dinner, ...day.meals?.dinner },
    },
    exercises: day.exercises ?? [],
    studies: day.studies ?? [],
    tasks: day.tasks ?? [],
    waterCups: day.waterCups ?? 0,
    waterTargetCups: day.waterTargetCups ?? 5,
    notes: day.notes ?? "",
    updatedAt: day.updatedAt ?? empty.updatedAt,
  };
}
