// 期限が近い未完了課題のアプリ内通知。
import { formatDeadline, isValidDeadline } from "./deadline.js";

export const NOTIFICATION_DAYS = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

function utcDayOf(year, month, day) {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  date.setUTCHours(0, 0, 0, 0);
  return date.getTime();
}

// 期限文字列とローカル日付の差を、日数で返す。
export function daysUntilDeadline(deadline, today = new Date()) {
  if (!isValidDeadline(deadline)) return null;

  const [year, month, day] = deadline.split("-").map(Number);
  const deadlineDay = utcDayOf(year, month, day);
  const todayDay = utcDayOf(today.getFullYear(), today.getMonth() + 1, today.getDate());
  return Math.round((deadlineDay - todayDay) / DAY_MS);
}

// 期限当日から3日以内で、完了していない課題だけを近い順に返す。
export function upcomingTasks(tasks, today = new Date(), days = NOTIFICATION_DAYS) {
  return tasks
    .map((task) => ({ task, remaining: daysUntilDeadline(task.deadline, today) }))
    .filter(({ task, remaining }) => task.status !== "done" && remaining !== null && remaining >= 0 && remaining <= days)
    .sort((a, b) => a.remaining - b.remaining)
    .map(({ task }) => task);
}

function remainingLabel(remaining) {
  return remaining === 0 ? "今日が期限" : `あと${remaining}日`;
}

// 通知領域を毎回作り直し、一覧更新時の重複表示を防ぐ。
export function renderNotifications(container, tasks, today = new Date()) {
  const targets = upcomingTasks(tasks, today);
  container.replaceChildren();
  container.hidden = targets.length === 0;
  if (targets.length === 0) return targets;

  const heading = document.createElement("strong");
  heading.textContent = `期限が近い課題（${targets.length}件）`;
  container.appendChild(heading);

  const list = document.createElement("ul");
  for (const task of targets) {
    const item = document.createElement("li");
    const title = document.createElement("strong");
    title.textContent = task.title;
    const remaining = daysUntilDeadline(task.deadline, today);
    const detail = document.createElement("span");
    detail.textContent = `${formatDeadline(task.deadline)}・${remainingLabel(remaining)}`;
    item.append(title, detail);
    list.appendChild(item);
  }
  container.appendChild(list);
  return targets;
}
