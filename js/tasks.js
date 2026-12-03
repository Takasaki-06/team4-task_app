// 課題のデータ操作（チームごとに teams/{teamId}/tasks に保存する）
import {
  collection,
  addDoc,
  query,
  orderBy,
  onSnapshot,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { db } from "./firebase.js";
import { displayNameOf } from "./teams.js";

const tasksRef = (teamId) => collection(db, "teams", teamId, "tasks");

// チームの課題一覧をリアルタイムで受け取る（他の端末で登録された課題もすぐ反映される）
export function watchTasks(teamId, onChange, onError) {
  const tasksQuery = query(tasksRef(teamId), orderBy("createdAt", "desc"));
  return onSnapshot(
    tasksQuery,
    (snapshot) => onChange(snapshot.docs.map((d) => ({ id: d.id, ...d.data() }))),
    onError
  );
}

// チームに課題を登録する
export function addTask(teamId, user, { title, memo }) {
  return addDoc(tasksRef(teamId), {
    title,
    memo,
    createdAt: serverTimestamp(),
    createdBy: user.uid,
    createdByName: displayNameOf(user),
  });
}
