"use client";

import {
  Activity,
  BarChart3,
  BookOpen,
  CalendarDays,
  Check,
  Circle,
  ClipboardCheck,
  Droplets,
  Home,
  Minus,
  Moon,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Scale,
  Square,
  Sun,
  Trash2,
  Utensils,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { createEmptyDay, getStoredDay, getStoredDays, putStoredDay } from "@/lib/db";
import type {
  ExerciseLog,
  LifeDay,
  MealKey,
  StudyLog,
  TaskLog,
  WeatherSnapshot,
} from "@/lib/types";

type Tab = "today" | "history" | "stats";

const mealLabels: Record<MealKey, string> = {
  breakfast: "早餐",
  lunch: "午餐",
  dinner: "晚餐",
};

const navItems: { key: Tab; label: string; icon: typeof Home }[] = [
  { key: "today", label: "今日", icon: Home },
  { key: "history", label: "回顾", icon: CalendarDays },
  { key: "stats", label: "统计", icon: BarChart3 },
];

function todayKey() {
  return dateKey(new Date());
}

function dateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function uid() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function minutesLabel(minutes: number) {
  if (!minutes) return "0 分钟";
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${rest} 分钟`;
  if (!rest) return `${hours} 小时`;
  return `${hours} 小时 ${rest} 分钟`;
}

function completedTasks(day: LifeDay) {
  return day.tasks.filter((task) => task.done).length;
}

function exerciseMinutes(day: LifeDay) {
  return day.exercises.reduce((sum, item) => sum + item.minutes, 0);
}

function studyMinutes(day: LifeDay) {
  return day.studies.reduce((sum, item) => sum + item.minutes, 0);
}

function taskCompletionRate(day: LifeDay) {
  if (day.tasks.length === 0) return 0;
  return Math.round((completedTasks(day) / day.tasks.length) * 100);
}

function exerciseSummary(day: LifeDay) {
  const total = exerciseMinutes(day);
  if (day.exercises.length === 0) return "运动 0 分钟";

  const types = Array.from(new Set(day.exercises.map((item) => item.type))).slice(
    0,
    2,
  );
  const suffix = day.exercises.length > 2 ? "等" : "";
  return `运动 ${types.join(" / ")}${suffix} ${minutesLabel(total)}`;
}

function getCurrentWeekDates() {
  const today = new Date();
  const day = today.getDay();
  const mondayOffset = day === 0 ? -6 : 1 - day;
  const monday = new Date(today);
  monday.setHours(0, 0, 0, 0);
  monday.setDate(today.getDate() + mondayOffset);

  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(monday);
    date.setDate(monday.getDate() + index);
    return dateKey(date);
  });
}

export default function HomePage() {
  const [tab, setTab] = useState<Tab>("today");
  const [selectedDate, setSelectedDate] = useState(todayKey());
  const [day, setDay] = useState<LifeDay>(() => createEmptyDay(todayKey()));
  const [allDays, setAllDays] = useState<LifeDay[]>([]);
  const [isReady, setIsReady] = useState(false);
  const [weather, setWeather] = useState<WeatherSnapshot | null>(null);
  const [weatherBusy, setWeatherBusy] = useState(false);

  const totalStudy = useMemo(
    () => studyMinutes(day),
    [day],
  );
  const totalExercise = useMemo(
    () => exerciseMinutes(day),
    [day],
  );

  const refreshDays = useCallback(async () => {
    const rows = await getStoredDays();
    setAllDays(rows);
  }, []);

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const savedDay = await getStoredDay(selectedDate);
        if (!active) return;
        setDay(savedDay ?? createEmptyDay(selectedDate));
      } catch {
        if (!active) return;
        setDay(createEmptyDay(selectedDate));
      } finally {
        if (active) setIsReady(true);
      }
    }

    load();
    return () => {
      active = false;
    };
  }, [selectedDate]);

  useEffect(() => {
    let active = true;

    getStoredDays()
      .then((rows) => {
        if (active) setAllDays(rows);
      })
      .catch(() => {
        if (active) setAllDays([]);
      });

    return () => {
      active = false;
    };
  }, []);

  function updateDay(recipe: (draft: LifeDay) => LifeDay) {
    setDay((current) => {
      const next = { ...recipe(current), updatedAt: new Date().toISOString() };
      putStoredDay(next).then(refreshDays);
      return next;
    });
  }

  async function fetchWeather() {
    if (!navigator.geolocation) {
      setWeather({
        temperature: null,
        windSpeed: null,
        description: "当前浏览器不支持定位",
      });
      return;
    }

    setWeatherBusy(true);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          const { latitude, longitude } = position.coords;
          const params = new URLSearchParams({
            latitude: latitude.toString(),
            longitude: longitude.toString(),
            current: "temperature_2m,wind_speed_10m",
            timezone: "auto",
          });
          const response = await fetch(
            `https://api.open-meteo.com/v1/forecast?${params.toString()}`,
          );
          const data = await response.json();
          setWeather({
            temperature: Math.round(data.current?.temperature_2m ?? 0),
            windSpeed: Math.round(data.current?.wind_speed_10m ?? 0),
            description: "来自 Open-Meteo",
          });
        } catch {
          setWeather({
            temperature: null,
            windSpeed: null,
            description: "天气获取失败，稍后再试",
          });
        } finally {
          setWeatherBusy(false);
        }
      },
      () => {
        setWeatherBusy(false);
        setWeather({
          temperature: null,
          windSpeed: null,
          description: "需要允许定位后获取天气",
        });
      },
    );
  }

  return (
    <main className="min-h-dvh bg-[#f5f7f8] text-[#242424]">
      <div className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col">
        <header className="sticky top-0 z-20 border-b border-black/10 bg-[#f5f7f8]/95 px-4 py-4 backdrop-blur md:px-8">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-[#6f6257]">LivingUp</p>
              <h1 className="text-2xl font-semibold tracking-normal text-[#1f1f1f]">
                生活记录
              </h1>
            </div>
            <label className="flex items-center gap-2 rounded-md border border-black/10 bg-white px-3 py-2 text-sm shadow-sm">
              <CalendarDays size={16} />
              <input
                aria-label="选择日期"
                className="bg-transparent outline-none"
                type="date"
                value={selectedDate}
                onChange={(event) => setSelectedDate(event.target.value)}
              />
            </label>
          </div>
        </header>

        <section className="flex-1 px-4 pb-24 pt-4 md:px-8 md:pb-10">
          {!isReady ? (
            <div className="py-16 text-center text-sm text-[#6f6257]">
              正在读取本地记录...
            </div>
          ) : (
            <>
              {tab === "today" && (
                <TodayView
                  day={day}
                  weather={weather}
                  weatherBusy={weatherBusy}
                  totalExercise={totalExercise}
                  totalStudy={totalStudy}
                  onFetchWeather={fetchWeather}
                  onUpdate={updateDay}
                />
              )}
              {tab === "history" && (
                <HistoryView
                  days={allDays}
                  onSelect={(date) => {
                    setSelectedDate(date);
                    setTab("today");
                  }}
                />
              )}
              {tab === "stats" && <StatsView days={allDays} />}
            </>
          )}
        </section>

        <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-black/10 bg-white/95 px-3 py-2 shadow-[0_-8px_30px_rgba(0,0,0,0.08)] backdrop-blur md:hidden">
          <div className="mx-auto grid max-w-md grid-cols-3 gap-2">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.key;
              return (
                <button
                  className={`flex h-12 flex-col items-center justify-center rounded-md text-xs font-medium transition ${
                    active
                      ? "bg-[#1f1f1f] text-white"
                      : "text-[#6f6257] hover:bg-black/5"
                  }`}
                  key={item.key}
                  onClick={() => setTab(item.key)}
                  type="button"
                >
                  <Icon size={18} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </nav>

        <nav className="hidden border-t border-black/10 bg-white px-8 py-3 md:block">
          <div className="mx-auto flex max-w-3xl justify-center gap-2">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.key;
              return (
                <button
                  className={`flex h-11 items-center gap-2 rounded-md px-5 text-sm font-medium transition ${
                    active
                      ? "bg-[#1f1f1f] text-white"
                      : "text-[#6f6257] hover:bg-black/5"
                  }`}
                  key={item.key}
                  onClick={() => setTab(item.key)}
                  type="button"
                >
                  <Icon size={18} />
                  {item.label}
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    </main>
  );
}

function TodayView({
  day,
  weather,
  weatherBusy,
  totalExercise,
  totalStudy,
  onFetchWeather,
  onUpdate,
}: {
  day: LifeDay;
  weather: WeatherSnapshot | null;
  weatherBusy: boolean;
  totalExercise: number;
  totalStudy: number;
  onFetchWeather: () => void;
  onUpdate: (recipe: (draft: LifeDay) => LifeDay) => void;
}) {
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Metric icon={BookOpen} label="学习" value={minutesLabel(totalStudy)} />
        <Metric
          icon={Activity}
          label="运动"
          value={minutesLabel(totalExercise)}
        />
        <Metric
          icon={ClipboardCheck}
          label="任务"
          value={`${completedTasks(day)} / ${day.tasks.length}`}
        />
        <WeatherCard
          busy={weatherBusy}
          onFetch={onFetchWeather}
          weather={weather}
        />
      </div>

      <div className="grid items-stretch gap-4 lg:grid-cols-[1.1fr_0.9fr]">
        <section className="flex flex-col gap-4">
          <Panel title="起居" icon={Sun}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="起床">
                <input
                  className="control"
                  type="time"
                  value={day.wakeTime}
                  onChange={(event) =>
                    onUpdate((draft) => ({
                      ...draft,
                      wakeTime: event.target.value,
                    }))
                  }
                />
              </Field>
              <Field label="睡觉">
                <input
                  className="control"
                  type="time"
                  value={day.sleepTime}
                  onChange={(event) =>
                    onUpdate((draft) => ({
                      ...draft,
                      sleepTime: event.target.value,
                    }))
                  }
                />
              </Field>
            </div>
          </Panel>

          <Panel title="三餐" icon={Utensils}>
            <div className="space-y-3">
              {(Object.keys(mealLabels) as MealKey[]).map((key) => (
                <div className="grid gap-2 sm:grid-cols-[110px_1fr]" key={key}>
                  <Field label={mealLabels[key]}>
                    <input
                      className="control"
                      type="time"
                      value={day.meals[key].time}
                      onChange={(event) =>
                        onUpdate((draft) => ({
                          ...draft,
                          meals: {
                            ...draft.meals,
                            [key]: {
                              ...draft.meals[key],
                              time: event.target.value,
                            },
                          },
                        }))
                      }
                    />
                  </Field>
                  <Field label="内容">
                    <input
                      className="control"
                      placeholder="吃了什么"
                      value={day.meals[key].content}
                      onChange={(event) =>
                        onUpdate((draft) => ({
                          ...draft,
                          meals: {
                            ...draft.meals,
                            [key]: {
                              ...draft.meals[key],
                              content: event.target.value,
                            },
                          },
                        }))
                      }
                    />
                  </Field>
                </div>
              ))}
            </div>
          </Panel>

          <StudyPanel day={day} onUpdate={onUpdate} />
        </section>

        <section className="flex flex-col gap-4">
          <TaskPanel day={day} onUpdate={onUpdate} />
          <ExercisePanel day={day} onUpdate={onUpdate} />
          <WeightPanel day={day} onUpdate={onUpdate} />
          <WaterPanel day={day} onUpdate={onUpdate} />
          <Panel
            className="flex flex-1 flex-col"
            contentClassName="flex flex-1"
            title="随手记"
            icon={Moon}
          >
            <textarea
              className="control min-h-28 resize-none lg:h-full"
              placeholder="今天有什么想记下来的？"
              value={day.notes}
              onChange={(event) =>
                onUpdate((draft) => ({ ...draft, notes: event.target.value }))
              }
            />
          </Panel>
        </section>
      </div>
    </div>
  );
}

function StudyPanel({
  day,
  onUpdate,
}: {
  day: LifeDay;
  onUpdate: (recipe: (draft: LifeDay) => LifeDay) => void;
}) {
  const [topic, setTopic] = useState("");
  const [note, setNote] = useState("");
  const [minutes, setMinutes] = useState(25);
  const [timerTopic, setTimerTopic] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => window.clearInterval(id);
  }, [running]);

  function addStudy() {
    const cleanTopic = topic.trim();
    if (!cleanTopic || minutes <= 0) return;
    const item: StudyLog = {
      id: uid(),
      topic: cleanTopic,
      minutes,
      note: note.trim(),
      startedAt: new Date().toISOString(),
    };
    onUpdate((draft) => ({ ...draft, studies: [item, ...draft.studies] }));
    setTopic("");
    setNote("");
    setMinutes(25);
  }

  function finishTimer() {
    const elapsed = Math.max(1, Math.round(seconds / 60));
    const item: StudyLog = {
      id: uid(),
      topic: timerTopic.trim() || "专注学习",
      minutes: elapsed,
      note: "计时记录",
      startedAt: new Date().toISOString(),
    };
    onUpdate((draft) => ({ ...draft, studies: [item, ...draft.studies] }));
    setRunning(false);
    setSeconds(0);
    setTimerTopic("");
  }

  return (
    <Panel title="学习" icon={BookOpen}>
      <div className="space-y-4">
        <div className="rounded-md border border-black/10 bg-[#eef4ef] p-3">
          <div className="flex items-center justify-between gap-3">
            <input
              className="min-w-0 flex-1 bg-transparent text-sm outline-none"
              placeholder="正在学什么"
              value={timerTopic}
              onChange={(event) => setTimerTopic(event.target.value)}
            />
            <div className="font-mono text-lg font-semibold">
              {String(Math.floor(seconds / 60)).padStart(2, "0")}:
              {String(seconds % 60).padStart(2, "0")}
            </div>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2">
            <IconButton
              label={running ? "暂停" : "开始"}
              onClick={() => setRunning((value) => !value)}
              icon={running ? Pause : Play}
            />
            <IconButton
              label="完成"
              onClick={finishTimer}
              icon={Check}
              disabled={seconds === 0}
            />
            <IconButton
              label="重置"
              onClick={() => {
                setRunning(false);
                setSeconds(0);
              }}
              icon={RefreshCw}
            />
          </div>
        </div>

        <div className="grid gap-2 sm:grid-cols-[1fr_110px]">
          <input
            className="control"
            placeholder="学习内容"
            value={topic}
            onChange={(event) => setTopic(event.target.value)}
          />
          <input
            className="control"
            min={1}
            type="number"
            value={minutes}
            onChange={(event) => setMinutes(Number(event.target.value))}
          />
        </div>
        <div className="grid gap-2 sm:grid-cols-[1fr_110px]">
          <input
            className="control"
            placeholder="备注"
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
          <IconButton label="添加" onClick={addStudy} icon={Plus} />
        </div>

        <LogList
          empty="还没有学习记录"
          items={day.studies}
          render={(item) => (
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{item.topic}</p>
                <p className="text-xs text-[#6f6257]">
                  {minutesLabel(item.minutes)}
                  {item.note ? ` · ${item.note}` : ""}
                </p>
              </div>
              <button
                aria-label="删除学习记录"
                className="icon-soft"
                onClick={() =>
                  onUpdate((draft) => ({
                    ...draft,
                    studies: draft.studies.filter((log) => log.id !== item.id),
                  }))
                }
                type="button"
              >
                <Trash2 size={16} />
              </button>
            </div>
          )}
        />
      </div>
    </Panel>
  );
}

function TaskPanel({
  day,
  onUpdate,
}: {
  day: LifeDay;
  onUpdate: (recipe: (draft: LifeDay) => LifeDay) => void;
}) {
  const [title, setTitle] = useState("");

  function addTask() {
    const cleanTitle = title.trim();
    if (!cleanTitle) return;
    const task: TaskLog = {
      id: uid(),
      title: cleanTitle,
      done: false,
      createdAt: new Date().toISOString(),
    };
    onUpdate((draft) => ({ ...draft, tasks: [...draft.tasks, task] }));
    setTitle("");
  }

  return (
    <Panel title="任务" icon={ClipboardCheck}>
      <div className="space-y-3">
        <div className="grid grid-cols-[1fr_44px] gap-2">
          <input
            className="control"
            placeholder="添加今天要做的事"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") addTask();
            }}
          />
          <button
            aria-label="添加任务"
            className="icon-primary"
            onClick={addTask}
            type="button"
          >
            <Plus size={18} />
          </button>
        </div>

        <LogList
          empty="今天还没有任务"
          items={day.tasks}
          render={(task) => (
            <div className="flex items-center gap-3">
              <button
                aria-label={task.done ? "标记未完成" : "标记完成"}
                className="icon-soft shrink-0"
                onClick={() =>
                  onUpdate((draft) => ({
                    ...draft,
                    tasks: draft.tasks.map((item) =>
                      item.id === task.id ? { ...item, done: !item.done } : item,
                    ),
                  }))
                }
                type="button"
              >
                {task.done ? <Check size={16} /> : <Circle size={16} />}
              </button>
              <span
                className={`min-w-0 flex-1 truncate text-sm ${
                  task.done ? "text-[#8c8178] line-through" : ""
                }`}
              >
                {task.title}
              </span>
              <button
                aria-label="删除任务"
                className="icon-soft shrink-0"
                onClick={() =>
                  onUpdate((draft) => ({
                    ...draft,
                    tasks: draft.tasks.filter((item) => item.id !== task.id),
                  }))
                }
                type="button"
              >
                <Trash2 size={16} />
              </button>
            </div>
          )}
        />
      </div>
    </Panel>
  );
}

function ExercisePanel({
  day,
  onUpdate,
}: {
  day: LifeDay;
  onUpdate: (recipe: (draft: LifeDay) => LifeDay) => void;
}) {
  const [type, setType] = useState("");
  const [minutes, setMinutes] = useState(30);
  const [note, setNote] = useState("");

  function addExercise() {
    const cleanType = type.trim();
    if (!cleanType || minutes <= 0) return;
    const item: ExerciseLog = {
      id: uid(),
      type: cleanType,
      minutes,
      note: note.trim(),
    };
    onUpdate((draft) => ({ ...draft, exercises: [item, ...draft.exercises] }));
    setType("");
    setMinutes(30);
    setNote("");
  }

  return (
    <Panel title="运动" icon={Activity}>
      <div className="space-y-3">
        <div className="grid gap-2 sm:grid-cols-[1fr_100px]">
          <input
            className="control"
            placeholder="跑步、力量、瑜伽..."
            value={type}
            onChange={(event) => setType(event.target.value)}
          />
          <input
            className="control"
            min={1}
            type="number"
            value={minutes}
            onChange={(event) => setMinutes(Number(event.target.value))}
          />
        </div>
        <div className="grid gap-2 sm:grid-cols-[1fr_44px]">
          <input
            className="control"
            placeholder="备注"
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
          <button
            aria-label="添加运动"
            className="icon-primary"
            onClick={addExercise}
            type="button"
          >
            <Plus size={18} />
          </button>
        </div>

        <LogList
          empty="今天还没有运动记录"
          items={day.exercises}
          render={(item) => (
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{item.type}</p>
                <p className="text-xs text-[#6f6257]">
                  {minutesLabel(item.minutes)}
                  {item.note ? ` · ${item.note}` : ""}
                </p>
              </div>
              <button
                aria-label="删除运动记录"
                className="icon-soft"
                onClick={() =>
                  onUpdate((draft) => ({
                    ...draft,
                    exercises: draft.exercises.filter(
                      (log) => log.id !== item.id,
                    ),
                  }))
                }
                type="button"
              >
                <Trash2 size={16} />
              </button>
            </div>
          )}
        />
      </div>
    </Panel>
  );
}

function WeightPanel({
  day,
  onUpdate,
}: {
  day: LifeDay;
  onUpdate: (recipe: (draft: LifeDay) => LifeDay) => void;
}) {
  return (
    <Panel title="晨起体重" icon={Scale}>
      <Field label="空腹体重">
        <div className="grid grid-cols-[1fr_56px] gap-2">
          <input
            className="control"
            inputMode="decimal"
            placeholder="例如 62.5"
            value={day.morningWeightKg}
            onChange={(event) =>
              onUpdate((draft) => ({
                ...draft,
                morningWeightKg: event.target.value,
              }))
            }
          />
          <div className="flex h-11 items-center justify-center rounded-md border border-black/10 bg-[#eef4ef] text-sm font-medium text-[#305c54]">
            kg
          </div>
        </div>
      </Field>
    </Panel>
  );
}

function WaterPanel({
  day,
  onUpdate,
}: {
  day: LifeDay;
  onUpdate: (recipe: (draft: LifeDay) => LifeDay) => void;
}) {
  const cups = day.waterCups ?? 0;
  const liters = ((cups * 500) / 1000).toFixed(1);
  const target = 5;

  function setCups(nextCups: number) {
    onUpdate((draft) => ({
      ...draft,
      waterCups: Math.max(0, Math.min(target, nextCups)),
      waterTargetCups: target,
    }));
  }

  return (
    <Panel title="喝水" icon={Droplets}>
      <div className="space-y-3">
        <div className="flex items-end justify-between gap-3">
          <div>
            <div className="text-2xl font-semibold">
              {cups} / {target} 杯
            </div>
            <div className="mt-1 text-xs text-[#6f6257]">
              已饮 {liters}L · 目标 2.5L
            </div>
          </div>
          <div className="flex gap-2">
            <button
              aria-label="减少一杯水"
              className="icon-soft"
              onClick={() => setCups(cups - 1)}
              type="button"
            >
              <Minus size={16} />
            </button>
            <button
              aria-label="增加一杯水"
              className="icon-primary min-w-11"
              onClick={() => setCups(cups + 1)}
              type="button"
            >
              <Plus size={18} />
            </button>
          </div>
        </div>

      </div>
    </Panel>
  );
}

function HistoryView({
  days,
  onSelect,
}: {
  days: LifeDay[];
  onSelect: (date: string) => void;
}) {
  if (days.length === 0) {
    return (
      <EmptyState
        title="还没有历史记录"
        text="从今日页开始记录后，这里会自动汇总每天的生活片段。"
      />
    );
  }

  return (
    <div className="space-y-3">
      {days.map((item) => {
        const study = studyMinutes(item);
        return (
          <button
            className="w-full rounded-md border border-black/10 bg-white p-4 text-left shadow-sm transition hover:border-black/20"
            key={item.date}
            onClick={() => onSelect(item.date)}
            type="button"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-base font-semibold">{item.date}</p>
                <p className="mt-1 text-sm text-[#6f6257]">
                  起床 {item.wakeTime || "--:--"} · 睡觉{" "}
                  {item.sleepTime || "--:--"}
                </p>
              </div>
              <span className="rounded-md bg-[#e0efe4] px-2 py-1 text-xs font-medium text-[#285b3a]">
                {completedTasks(item)} / {item.tasks.length}
              </span>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-2 text-sm text-[#4d4741] sm:grid-cols-3">
              <span>学习 {minutesLabel(study)}</span>
              <span>{exerciseSummary(item)}</span>
              <span>体重 {item.morningWeightKg || "--"} kg</span>
            </div>
          </button>
        );
      })}
    </div>
  );
}

function StatsView({ days }: { days: LifeDay[] }) {
  const weekDates = getCurrentWeekDates();
  const daysByDate = new Map(days.map((day) => [day.date, day]));
  const weekRows = weekDates.map((date) => {
    const day = daysByDate.get(date) ?? createEmptyDay(date);
    return {
      date,
      study: studyMinutes(day),
      exercise: exerciseMinutes(day),
      taskRate: taskCompletionRate(day),
      hasTasks: day.tasks.length > 0,
    };
  });
  const totals = weekRows.reduce(
    (sum, item) => {
      sum.study += item.study;
      sum.exercise += item.exercise;
      if (item.hasTasks) {
        sum.taskRate += item.taskRate;
        sum.taskDays += 1;
      }
      return sum;
    },
    { study: 0, exercise: 0, taskRate: 0, taskDays: 0 },
  );
  const averageTaskRate = totals.taskDays
    ? Math.round(totals.taskRate / totals.taskDays)
    : 0;
  const maxStudy = Math.max(1, ...weekRows.map((item) => item.study));
  const maxExercise = Math.max(1, ...weekRows.map((item) => item.exercise));

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Metric icon={BookOpen} label="本周学习" value={minutesLabel(totals.study)} />
        <Metric
          icon={Activity}
          label="本周运动"
          value={minutesLabel(totals.exercise)}
        />
        <Metric
          icon={ClipboardCheck}
          label="本周任务完成率"
          value={`${averageTaskRate}%`}
        />
      </div>

      <Panel title="本周数据" icon={BarChart3}>
        <div className="mb-4 flex flex-wrap gap-3 text-xs text-[#6f6257]">
          <Legend color="#305c54" label="学习时间" />
          <Legend color="#4f7fb8" label="运动时长" />
          <Legend color="#c08b4b" label="任务完成率" />
        </div>

        <div className="flex h-72 items-end gap-3 overflow-x-auto pb-2">
          {weekRows.map((item) => {
            return (
              <div
                className="flex h-full min-w-20 flex-1 flex-col justify-end gap-2"
                key={item.date}
              >
                <div className="grid flex-1 grid-cols-3 items-end gap-1 rounded-md bg-[#eef4ef] px-2 pt-3">
                  <div
                    className="rounded-t-md bg-[#305c54]"
                    style={{
                      height: `${barHeight(item.study, maxStudy)}%`,
                    }}
                    title={`${item.date} 学习 ${minutesLabel(item.study)}`}
                  />
                  <div
                    className="rounded-t-md bg-[#4f7fb8]"
                    style={{
                      height: `${barHeight(item.exercise, maxExercise)}%`,
                    }}
                    title={`${item.date} 运动 ${minutesLabel(item.exercise)}`}
                  />
                  <div
                    className="rounded-t-md bg-[#c08b4b]"
                    style={{
                      height: `${barHeight(item.taskRate, 100)}%`,
                    }}
                    title={`${item.date} 任务完成率 ${item.taskRate}%`}
                  />
                </div>
                <div className="text-center text-xs text-[#6f6257]">
                  {item.date.slice(5)}
                </div>
              </div>
            );
          })}
        </div>
      </Panel>
    </div>
  );
}

function Metric({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Home;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-md border border-black/10 bg-white p-4 shadow-sm">
      <div className="flex items-center gap-2 text-sm text-[#6f6257]">
        <Icon size={17} />
        {label}
      </div>
      <div className="mt-2 text-xl font-semibold">{value}</div>
    </div>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span
        className="h-3 w-3 rounded-sm"
        style={{ backgroundColor: color }}
      />
      {label}
    </span>
  );
}

function barHeight(value: number, max: number) {
  if (value <= 0) return 4;
  return Math.max(10, Math.round((value / max) * 100));
}

function WeatherCard({
  weather,
  busy,
  onFetch,
}: {
  weather: WeatherSnapshot | null;
  busy: boolean;
  onFetch: () => void;
}) {
  return (
    <div className="rounded-md border border-black/10 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm text-[#6f6257]">
          <Sun size={17} />
          天气
        </div>
        <button
          aria-label="刷新天气"
          className="icon-soft"
          disabled={busy}
          onClick={onFetch}
          type="button"
        >
          <RefreshCw className={busy ? "animate-spin" : ""} size={15} />
        </button>
      </div>
      <div className="mt-2 text-xl font-semibold">
        {weather?.temperature !== null && weather?.temperature !== undefined
          ? `${weather.temperature}°C`
          : "--"}
      </div>
      <div className="mt-1 text-xs text-[#6f6257]">
        {weather?.windSpeed !== null && weather?.windSpeed !== undefined
          ? `风速 ${weather.windSpeed} km/h · ${weather.description}`
          : weather?.description || "点击刷新获取"}
      </div>
    </div>
  );
}

function Panel({
  className = "",
  contentClassName = "",
  children,
  icon: Icon,
  title,
}: {
  className?: string;
  contentClassName?: string;
  children: React.ReactNode;
  icon: typeof Home;
  title: string;
}) {
  return (
    <section
      className={`rounded-md border border-black/10 bg-white p-4 shadow-sm ${className}`}
    >
      <div className="mb-4 flex items-center gap-2">
        <Icon size={18} />
        <h2 className="text-base font-semibold">{title}</h2>
      </div>
      <div className={contentClassName}>{children}</div>
    </section>
  );
}

function Field({
  children,
  label,
}: {
  children: React.ReactNode;
  label: string;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-[#6f6257]">
        {label}
      </span>
      {children}
    </label>
  );
}

function IconButton({
  disabled,
  icon: Icon,
  label,
  onClick,
}: {
  disabled?: boolean;
  icon: typeof Home;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      className="flex h-10 items-center justify-center gap-2 rounded-md bg-[#1f1f1f] px-3 text-sm font-medium text-white transition hover:bg-[#34312e] disabled:cursor-not-allowed disabled:bg-[#b9b0a8]"
      disabled={disabled}
      onClick={onClick}
      type="button"
    >
      <Icon size={16} />
      {label}
    </button>
  );
}

function LogList<T>({
  empty,
  items,
  render,
}: {
  empty: string;
  items: T[];
  render: (item: T) => React.ReactNode;
}) {
  if (items.length === 0) {
    return (
      <div className="rounded-md border border-dashed border-black/15 bg-[#faf8f5] px-3 py-4 text-center text-sm text-[#6f6257]">
        {empty}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {items.map((item, index) => (
        <div
          className="rounded-md border border-black/10 bg-[#faf8f5] px-3 py-2"
          key={"id" in (item as object) ? String((item as { id: string }).id) : index}
        >
          {render(item)}
        </div>
      ))}
    </div>
  );
}

function EmptyState({ text, title }: { text: string; title: string }) {
  return (
    <div className="rounded-md border border-black/10 bg-white px-6 py-14 text-center shadow-sm">
      <Square className="mx-auto text-[#8c8178]" size={28} />
      <h2 className="mt-4 text-lg font-semibold">{title}</h2>
      <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-[#6f6257]">
        {text}
      </p>
    </div>
  );
}
