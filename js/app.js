import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import {
  getFirestore,
  collection,
  addDoc,
  query,
  orderBy,
  onSnapshot,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

const form = document.getElementById("task-form");
const titleInput = document.getElementById("task-title");
const memoInput = document.getElementById("task-memo");
const submitButton = document.getElementById("task-submit");
const formMessage = document.getElementById("form-message");
const taskList = document.getElementById("task-list");
const listMessage = document.getElementById("list-message");

if (firebaseConfig.apiKey === "YOUR_API_KEY") {
  listMessage.textContent =
    "js/firebase-config.js に Firebase の設定値を入力してください（README 参照）。";
  submitButton.disabled = true;
} else {
  start();
}

function start() {
  const app = initializeApp(firebaseConfig);
  const db = getFirestore(app);
  const tasksRef = collection(db, "tasks");

  // 課題を登録する
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const title = titleInput.value.trim();
    if (!title) {
      formMessage.textContent = "タイトルを入力してください。";
      return;
    }

    submitButton.disabled = true;
    formMessage.textContent = "登録中…";
    try {
      await addDoc(tasksRef, {
        title,
        memo: memoInput.value.trim(),
        createdAt: serverTimestamp(),
      });
      form.reset();
      formMessage.textContent = "登録しました。";
    } catch (error) {
      console.error(error);
      formMessage.textContent = "登録に失敗しました：" + error.message;
    } finally {
      submitButton.disabled = false;
    }
  });

  // 一覧をリアルタイムで表示する（他の端末で登録された課題もすぐ反映される）
  const tasksQuery = query(tasksRef, orderBy("createdAt", "desc"));
  onSnapshot(
    tasksQuery,
    (snapshot) => {
      taskList.replaceChildren();
      snapshot.forEach((doc) => taskList.appendChild(renderTask(doc.data())));
      listMessage.textContent = snapshot.empty ? "まだ課題はありません。" : "";
    },
    (error) => {
      console.error(error);
      listMessage.textContent = "一覧の取得に失敗しました：" + error.message;
    }
  );
}

function renderTask(task) {
  const li = document.createElement("li");

  const title = document.createElement("strong");
  title.textContent = task.title;
  li.appendChild(title);

  if (task.memo) {
    const memo = document.createElement("p");
    memo.textContent = task.memo;
    li.appendChild(memo);
  }

  return li;
}
