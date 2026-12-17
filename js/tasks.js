// 課題のデータ操作（チームごとに teams/{teamId}/tasks に保存する）
import {
  collection,
  doc,
  addDoc,
  updateDoc,
  query,
  where,
  orderBy,
  onSnapshot,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { db } from "./firebase.js";
import { displayNameOf } from "./teams.js";

const tasksRef = (teamId) => collection(db, "teams", teamId, "tasks");

// 看板ボードの列（課題の状態）。状態のない古い課題は「未着手」として扱う
export const STATUSES = [
  { id: "todo", label: "未着手" },
  { id: "doing", label: "進行中" },
  { id: "done", label: "完了" },
];
export const statusOf = (task) => (STATUSES.some((s) => s.id === task.status) ? task.status : "todo");

// 課題の重み（1 = 軽い 〜 5 = 重い）。重みのない古い課題は 1 として扱う
export const WEIGHTS = [
  { value: 1, label: "1（軽い）" },
  { value: 2, label: "2" },
  { value: 3, label: "3（ふつう）" },
  { value: 4, label: "4" },
  { value: 5, label: "5（重い）" },
];
export const weightOf = (task) => (WEIGHTS.some((w) => w.value === task.weight) ? task.weight : 1);

// 課題一覧をリアルタイムで受け取る
// 管理者はチームの課題をすべて、一般ユーザーは自分に割り振られた課題だけを受け取る
export function watchTasks(teamId, { uid, admin }, onChange, onError) {
  const tasksQuery = admin
    ? query(tasksRef(teamId), orderBy("createdAt", "desc"))
    : query(tasksRef(teamId), where("assigneeId", "==", uid)); // 複合インデックスを避けるため並べ替えは画面側で行う
  return onSnapshot(
    tasksQuery,
    (snapshot) => {
      const tasks = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      tasks.sort((a, b) => (b.createdAt?.toMillis() ?? Infinity) - (a.createdAt?.toMillis() ?? Infinity));
      onChange(tasks);
    },
    onError
  );
}

// チームに課題を登録し、メンバーに割り振る（管理者だけができる）
export function addTask(teamId, user, { title, memo, deadline, assigneeId, assigneeName, weight }) {
  return addDoc(tasksRef(teamId), {
    title,
    memo,
    createdAt: serverTimestamp(),
    createdBy: user.uid,
    createdByName: displayNameOf(user),
    assigneeId,
    assigneeName,
    status: "todo",
    weight,
    ...(deadline ? { deadline } : {}),
  });
}

// 課題の重みを変える（管理者と、その課題の担当者ができる。区分けは今後見直す）
export function setTaskWeight(teamId, taskId, weight) {
  return updateDoc(doc(tasksRef(teamId), taskId), { weight });
}

// 課題の状態（看板ボードの列）を変える（管理者と、その課題の担当者ができる）
export function setTaskStatus(teamId, taskId, status) {
  return updateDoc(doc(tasksRef(teamId), taskId), { status });
}
