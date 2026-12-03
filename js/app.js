import {
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import {
  collection,
  addDoc,
  query,
  orderBy,
  onSnapshot,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { auth, db, isConfigured } from "./firebase.js";

// ログイン
const loginSection = document.getElementById("login-section");
const loginButton = document.getElementById("login-button");
const loginMessage = document.getElementById("login-message");
const userSection = document.getElementById("user-section");
const userName = document.getElementById("user-name");
const logoutButton = document.getElementById("logout-button");

// 課題
const appSection = document.getElementById("app-section");
const form = document.getElementById("task-form");
const titleInput = document.getElementById("task-title");
const memoInput = document.getElementById("task-memo");
const submitButton = document.getElementById("task-submit");
const formMessage = document.getElementById("form-message");
const taskList = document.getElementById("task-list");
const listMessage = document.getElementById("list-message");

let currentUser = null;
let unsubscribeTasks = null;

if (!isConfigured) {
  loginMessage.textContent =
    "js/firebase-config.js に Firebase の設定値を入力してください（README 参照）。";
  loginButton.disabled = true;
} else {
  start();
}

function start() {
  const tasksRef = collection(db, "tasks");

  // Google アカウントでログインする
  loginButton.addEventListener("click", async () => {
    loginButton.disabled = true;
    loginMessage.textContent = "";
    try {
      await signInWithPopup(auth, new GoogleAuthProvider());
    } catch (error) {
      if (error.code === "auth/popup-blocked") {
        loginMessage.textContent =
          "ログイン画面のポップアップがブロックされました。ブラウザでこのサイトのポップアップを許可してから、もう一度押してください。";
      } else if (error.code !== "auth/popup-closed-by-user" && error.code !== "auth/cancelled-popup-request") {
        console.error(error);
        loginMessage.textContent = "ログインに失敗しました：" + error.message;
      }
    } finally {
      loginButton.disabled = false;
    }
  });

  logoutButton.addEventListener("click", () => signOut(auth));

  // ログイン状態が変わったら画面を切り替える
  onAuthStateChanged(auth, (user) => {
    currentUser = user;
    loginSection.hidden = Boolean(user);
    userSection.hidden = !user;
    appSection.hidden = !user;

    if (unsubscribeTasks) {
      unsubscribeTasks();
      unsubscribeTasks = null;
    }
    taskList.replaceChildren();
    formMessage.textContent = "";
    listMessage.textContent = "";

    if (user) {
      userName.textContent = user.displayName || user.email;
      unsubscribeTasks = watchTasks(tasksRef);
    }
  });

  // 課題を登録する
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!currentUser) return;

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
        createdBy: currentUser.uid,
        createdByName: currentUser.displayName || currentUser.email || "",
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
}

// 一覧をリアルタイムで表示する（他の端末で登録された課題もすぐ反映される）
function watchTasks(tasksRef) {
  const tasksQuery = query(tasksRef, orderBy("createdAt", "desc"));
  return onSnapshot(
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

  if (task.createdByName) {
    const author = document.createElement("span");
    author.textContent = "（登録：" + task.createdByName + "）";
    li.appendChild(author);
  }

  if (task.memo) {
    const memo = document.createElement("p");
    memo.textContent = task.memo;
    li.appendChild(memo);
  }

  return li;
}
