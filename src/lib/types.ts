export type MealKey = "breakfast" | "lunch" | "dinner";

export type MealLog = {
  time: string;
  content: string;
};

export type ExerciseLog = {
  id: string;
  type: string;
  minutes: number;
  note: string;
};

export type StudyLog = {
  id: string;
  topic: string;
  minutes: number;
  note: string;
  startedAt: string;
};

export type TaskLog = {
  id: string;
  title: string;
  done: boolean;
  createdAt: string;
};

export type LifeDay = {
  date: string;
  wakeTime: string;
  sleepTime: string;
  morningWeightKg: string;
  meals: Record<MealKey, MealLog>;
  exercises: ExerciseLog[];
  studies: StudyLog[];
  tasks: TaskLog[];
  waterCups: number;
  waterTargetCups: number;
  notes: string;
  updatedAt: string;
};

export type WeatherSnapshot = {
  temperature: number | null;
  windSpeed: number | null;
  description: string;
};
