// 課題の期限に関する処理。期限はタイムゾーンの影響を受けない日付文字列で扱う。

const DEADLINE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

// YYYY-MM-DD 形式かつ実在する日付かを検証する。
export function isValidDeadline(value) {
  if (typeof value !== "string" || !DEADLINE_PATTERN.test(value)) return false;

  const [year, month, day] = value.split("-").map(Number);
  const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysInMonth = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth[month - 1];
}

// 空欄は未設定として null、不正値は null を返す。
export function normalizeDeadline(value) {
  const deadline = typeof value === "string" ? value.trim() : "";
  return deadline === "" ? null : isValidDeadline(deadline) ? deadline : null;
}

export function formatDeadline(deadline) {
  if (!isValidDeadline(deadline)) return "";
  const [year, month, day] = deadline.split("-").map(Number);
  return `期限：${year}年${month}月${day}日`;
}

// 今日の日付（この端末の日付）を YYYY-MM-DD で返す。
export function todayString(now = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

// 期限の日を過ぎていれば期限切れ（期限の当日はまだ期限内）。YYYY-MM-DD は文字列のまま比べられる。
export function isOverdue(deadline, today = todayString()) {
  return isValidDeadline(deadline) && deadline < today;
}
