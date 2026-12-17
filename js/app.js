import {
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { auth, isConfigured } from "./firebase.js";
import {
  watchMyTeams,
  createTeam,
  getTeam,
  joinTeam,
  inviteUrlOf,
  isAdmin,
  setAdmin,
  weightLimitOf,
  setWeightLimit,
  WEIGHT_LIMIT_MAX,
} from "./teams.js";
import { watchTasks, addTask, setTaskStatus, setTaskWeight, STATUSES, statusOf, WEIGHTS, weightOf } from "./tasks.js";
import { formatDeadline, normalizeDeadline, isOverdue } from "./deadline.js";
import { renderNotifications } from "./notification.js";

const $ = (id) => document.getElementById(id);

// ログイン
const loginSection = $("login-section");
const loginGuide = $("login-guide");
const loginButton = $("login-button");
const loginMessage = $("login-message");
const userSection = $("user-section");
const userName = $("user-name");
const logoutButton = $("logout-button");
const appSection = $("app-section");

// 招待
const inviteSection = $("invite-section");
const inviteText = $("invite-text");
const inviteJoinButton = $("invite-join-button");
const inviteCancelButton = $("invite-cancel-button");
const inviteMessage = $("invite-message");

// チーム
const teamEmpty = $("team-empty");
const teamSelectArea = $("team-select-area");
const teamSelect = $("team-select");
const teamForm = $("team-form");
const teamNameInput = $("team-name");
const teamSubmit = $("team-submit");
const teamMessage = $("team-message");
const joinForm = $("join-form");
const joinInput = $("join-input");
const teamSection = $("team-section");
const teamTitle = $("team-title");
const myRole = $("my-role");
const memberMessage = $("member-message");
const memberList = $("member-list");
const inviteUrlInput = $("invite-url");
const inviteCopyButton = $("invite-copy-button");
const inviteCopyMessage = $("invite-copy-message");

// 課題
const taskFormSection = $("task-form-section");
const taskListTitle = $("task-list-title");
const assigneeSelect = $("task-assignee");
const taskForm = $("task-form");
const titleInput = $("task-title");
const memoInput = $("task-memo");
const deadlineInput = $("task-deadline");
const taskSubmit = $("task-submit");
const formMessage = $("form-message");
const board = $("board");
const weightSelect = $("task-weight");
const myWeight = $("my-weight");
const myLimit = $("my-limit");
const capacity = $("capacity");
const capacityFill = $("capacity-fill");
const assigneeLoad = $("assignee-load");
const listMessage = $("list-message");
const taskNotification = $("task-notification");

// タブ
const tabButtons = document.querySelectorAll("[data-tab]");
const assignTabButton = $("tab-button-assign");
const tasksTabLabel = $("tasks-tab-label");
const inviteUrlArea = $("invite-url-area");

const SELECTED_TEAM_KEY = "selectedTeamId";
const TEAM_TABS = ["tasks", "assign", "members"]; // チームを選んでいるときだけ使えるタブ
let activeTab = "tasks";

let currentUser = null;
let teams = [];
let selectedTeamId = null;
let tasksAsAdmin = null; // 課題一覧を管理者として読んでいるか（権限が変わったら読み直す）
let preferredTeamId = null; // 作成・参加した直後に選びたいチーム
let pendingJoinId = new URLSearchParams(location.search).get("join");
let unsubscribeTeams = null;
let unsubscribeTasks = null;
let currentTasks = []; // 今見えている課題（重みの合計の計算に使う）

if (!isConfigured) {
  loginMessage.textContent =
    "js/firebase-config.js に Firebase の設定値を入力してください（README 参照）。";
  loginButton.disabled = true;
} else {
  start();
}

function start() {
  if (pendingJoinId) {
    loginGuide.textContent = "チームに招待されています。Google アカウントでログインすると参加できます。";
  }

  loginButton.addEventListener("click", login);
  logoutButton.addEventListener("click", () => signOut(auth));
  onAuthStateChanged(auth, onUserChanged);

  inviteJoinButton.addEventListener("click", acceptInvite);
  inviteCancelButton.addEventListener("click", clearInvite);

  teamSelect.addEventListener("change", () => selectTeam(teamSelect.value));
  teamForm.addEventListener("submit", submitTeam);
  joinForm.addEventListener("submit", submitJoinUrl);
  inviteCopyButton.addEventListener("click", copyInviteUrl);

  taskForm.addEventListener("submit", submitTask);
  weightSelect.replaceChildren(...WEIGHTS.map((w) => new Option(w.label, w.value)));
  weightSelect.value = "1";
  assigneeSelect.addEventListener("change", renderAssigneeLoad);
  weightSelect.addEventListener("change", renderAssigneeLoad);

  tabButtons.forEach((button) => button.addEventListener("click", () => showTab(button.dataset.tab)));
  showTab(activeTab);
}

// ---------- タブ ----------

function showTab(name) {
  const team = currentTeam();
  const admin = team && currentUser ? isAdmin(team, currentUser.uid) : false;
  // チームがなければ設定だけ、一般ユーザーは課題割り振りを開けない
  if (TEAM_TABS.includes(name) && !team) name = "settings";
  if (name === "assign" && !admin) name = "tasks";

  activeTab = name;
  tabButtons.forEach((button) => {
    const active = button.dataset.tab === name;
    button.classList.toggle("active", active);
    button.setAttribute("aria-selected", String(active));
  });
  for (const tab of [...TEAM_TABS, "settings"]) {
    $("tab-" + tab).hidden = tab !== name;
  }
}

// ---------- ログイン ----------

async function login() {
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
}

function onUserChanged(user) {
  currentUser = user;
  loginSection.hidden = Boolean(user);
  userSection.hidden = !user;
  appSection.hidden = !user;

  if (unsubscribeTeams) unsubscribeTeams();
  unsubscribeTeams = null;
  teams = [];
  selectTeam(null);
  teamMessage.textContent = "";

  if (!user) return;

  userName.textContent = user.displayName || user.email;
  unsubscribeTeams = watchMyTeams(user, onTeamsChanged, (error) => {
    console.error(error);
    teamMessage.textContent = "チームの取得に失敗しました：" + error.message;
  });
  showInvite();
}

// ---------- 招待 URL ----------

async function showInvite() {
  if (!pendingJoinId) {
    inviteSection.hidden = true;
    return;
  }

  inviteSection.hidden = false;
  inviteJoinButton.hidden = true;
  inviteMessage.textContent = "";
  inviteText.textContent = "招待を確認しています…";

  // Firestore の自動 ID は英数字なので、それ以外の文字が入っていたら無効な URL とみなす
  const team = /^[A-Za-z0-9]{1,64}$/.test(pendingJoinId) ? await getTeam(pendingJoinId).catch(() => null) : null;
  if (!team) {
    inviteText.textContent = "招待されたチームが見つかりません。URL が正しいか確認してください。";
    return;
  }
  if (team.memberIds.includes(currentUser.uid)) {
    preferredTeamId = team.id;
    onTeamsChanged(teams);
    teamMessage.textContent = `「${team.name}」にはすでに参加しています。`;
    clearInvite();
    return;
  }

  inviteText.textContent = `「${team.name}」に招待されています。参加しますか？`;
  inviteJoinButton.hidden = false;
}

async function acceptInvite() {
  inviteJoinButton.disabled = true;
  inviteMessage.textContent = "参加しています…";
  try {
    await joinTeam(currentUser, pendingJoinId);
    preferredTeamId = pendingJoinId;
    onTeamsChanged(teams);
    teamMessage.textContent = "チームに参加しました。";
    clearInvite();
  } catch (error) {
    console.error(error);
    inviteMessage.textContent = "参加に失敗しました：" + error.message;
  } finally {
    inviteJoinButton.disabled = false;
  }
}

// アプリ画面に貼り付けられた招待 URL から参加する
function submitJoinUrl(event) {
  event.preventDefault();
  const teamId = teamIdFromInviteUrl(joinInput.value.trim());
  if (!teamId) {
    teamMessage.textContent = "招待 URL の形式が正しくありません。メンバーから受け取った URL をそのまま貼り付けてください。";
    return;
  }
  teamMessage.textContent = "";
  joinForm.reset();
  pendingJoinId = teamId;
  showInvite();
  inviteSection.scrollIntoView({ block: "nearest" });
}

// 「…?join=チームID」の形の URL からチーム ID を取り出す（取り出せなければ null）
function teamIdFromInviteUrl(text) {
  try {
    return new URL(text).searchParams.get("join") || null;
  } catch {
    return null;
  }
}

// 招待の表示を閉じ、URL から ?join= を取り除く
function clearInvite() {
  pendingJoinId = null;
  inviteSection.hidden = true;
  const url = new URL(location.href);
  url.searchParams.delete("join");
  history.replaceState(null, "", url);
}

// ---------- チーム ----------

function onTeamsChanged(newTeams) {
  teams = newTeams;

  teamEmpty.hidden = teams.length > 0;
  teamSelectArea.hidden = teams.length === 0;
  teamSelect.replaceChildren(
    ...teams.map((team) => {
      const option = document.createElement("option");
      option.value = team.id;
      option.textContent = team.name;
      return option;
    })
  );

  const has = (id) => id && teams.some((team) => team.id === id);
  let next = selectedTeamId;
  if (has(preferredTeamId)) {
    next = preferredTeamId;
    preferredTeamId = null;
  } else if (!has(next)) {
    const saved = localStorage.getItem(SELECTED_TEAM_KEY);
    next = has(saved) ? saved : teams[0]?.id ?? null;
  }

  if (next !== selectedTeamId) {
    selectTeam(next);
  } else {
    teamSelect.value = selectedTeamId ?? "";
    const team = currentTeam();
    if (team && isAdmin(team, currentUser.uid) !== tasksAsAdmin) subscribeTasks(); // 権限が変わった
    renderTeam(); // メンバーが増えたときなどに表示を更新する
  }
}

function selectTeam(teamId) {
  selectedTeamId = teamId || null;
  if (selectedTeamId) {
    localStorage.setItem(SELECTED_TEAM_KEY, selectedTeamId);
    teamSelect.value = selectedTeamId;
  }

  formMessage.textContent = "";
  inviteCopyMessage.textContent = "";
  memberMessage.textContent = "";
  subscribeTasks();
  renderTeam();
}

function currentTeam() {
  return teams.find((t) => t.id === selectedTeamId) ?? null;
}

// 課題一覧を読み直す（管理者はすべて、一般ユーザーは自分に割り振られた課題だけ）
function subscribeTasks() {
  if (unsubscribeTasks) unsubscribeTasks();
  unsubscribeTasks = null;
  tasksAsAdmin = null;
  renderTasks([]);
  listMessage.textContent = "";

  const team = currentTeam();
  if (!team || !currentUser) return;
  tasksAsAdmin = isAdmin(team, currentUser.uid);
  unsubscribeTasks = watchTasks(team.id, { uid: currentUser.uid, admin: tasksAsAdmin }, renderTasks, (error) => {
    console.error(error);
    listMessage.textContent = "一覧の取得に失敗しました：" + error.message;
  });
}

function renderTeam() {
  const team = currentTeam();
  const hadTeam = !teamSection.hidden;
  teamSection.hidden = !team;
  inviteUrlArea.hidden = !team;
  myRole.hidden = !team;
  for (const tab of TEAM_TABS) $("tab-button-" + tab).hidden = !team;
  if (!team) {
    showTab("settings");
    return;
  }

  const admin = isAdmin(team, currentUser.uid);
  teamTitle.textContent = team.name;
  myRole.textContent = admin ? "管理者" : "一般";
  myRole.classList.toggle("admin", admin);
  assignTabButton.hidden = !admin;
  tasksTabLabel.textContent = admin ? "課題一覧" : "持っている課題";
  showTab(hadTeam ? activeTab : "tasks"); // チームを選んだ直後は課題一覧を開く

  const nameOf = (uid) => team.memberNames?.[uid] ?? "名前なし";
  renderMembers();

  // 課題の登録・割り振りは管理者だけ
  taskFormSection.hidden = !admin;
  taskListTitle.textContent = admin ? "チームの課題（すべて）" : "自分に割り振られた課題";
  const selected = assigneeSelect.value;
  assigneeSelect.replaceChildren(
    ...team.memberIds.map((uid) => {
      const option = document.createElement("option");
      option.value = uid;
      option.textContent = nameOf(uid);
      return option;
    })
  );
  if (team.memberIds.includes(selected)) assigneeSelect.value = selected;
  renderCapacity();
  renderAssigneeLoad();

  inviteUrlInput.value = inviteUrlOf(team.id);
}

// メンバー一覧（権限と、持っている重み／上限）
function renderMembers() {
  const team = currentTeam();
  if (!team || !currentUser) return;
  const admin = isAdmin(team, currentUser.uid);
  const nameOf = (uid) => team.memberNames?.[uid] ?? "名前なし";

  memberList.replaceChildren(
    ...team.memberIds.map((uid) => {
      const li = document.createElement("li");
      const memberIsAdmin = isAdmin(team, uid);

      const name = document.createElement("span");
      name.className = "member-name";
      name.textContent = nameOf(uid) + (uid === team.ownerId ? "（作成者・管理者）" : memberIsAdmin ? "（管理者）" : "（一般）");

      const tools = document.createElement("div");
      tools.className = "member-tools";

      // 持っている重み（一般ユーザーは他の人の課題が見えないので自分の分だけ）と上限
      // 上限を変えられるのは管理者だけ。一般ユーザーには上限を表示だけする
      const canSeeLoad = tasksAsAdmin || uid === currentUser.uid;
      const loadText = "重み " + (canSeeLoad ? loadOf(uid) : "―") + " / 上限";
      if (!admin) {
        const limitText = document.createElement("span");
        limitText.className = "muted";
        limitText.textContent = `${loadText} ${weightLimitOf(team, uid) ?? "なし"}`;
        tools.append(limitText);
      }
      const limitForm = document.createElement("form");
      limitForm.className = "limit-form";
      const load = document.createElement("span");
      load.className = "muted";
      load.textContent = loadText;
      const input = document.createElement("input");
      input.type = "number";
      input.min = "1";
      input.max = String(WEIGHT_LIMIT_MAX);
      input.placeholder = "なし";
      input.setAttribute("aria-label", nameOf(uid) + " の重みの上限");
      input.value = weightLimitOf(team, uid) ?? "";
      const save = document.createElement("button");
      save.type = "submit";
      save.textContent = "保存";
      limitForm.append(load, input, save);
      limitForm.addEventListener("submit", (event) => {
        event.preventDefault();
        changeWeightLimit(team.id, uid, input.value.trim());
      });
      if (admin) tools.append(limitForm);

      // 管理者は他のメンバーの権限を変えられる（作成者は常に管理者）
      if (admin && uid !== team.ownerId) {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = memberIsAdmin ? "一般ユーザーにする" : "管理者にする";
        button.addEventListener("click", () => changeRole(team.id, uid, !memberIsAdmin));
        tools.append(button);
      }

      li.append(name, tools);
      return li;
    })
  );
}

async function changeWeightLimit(teamId, uid, text) {
  if (!isAdmin(currentTeam(), currentUser.uid)) return; // 上限を決められるのは管理者だけ
  const limit = text === "" ? null : Number(text);
  if (limit !== null && !(Number.isInteger(limit) && limit >= 1 && limit <= WEIGHT_LIMIT_MAX)) {
    memberMessage.textContent = `上限は 1〜${WEIGHT_LIMIT_MAX} の整数で入力してください（空欄で上限なし）。`;
    return;
  }
  memberMessage.textContent = "保存しています…";
  try {
    await setWeightLimit(teamId, uid, limit);
    memberMessage.textContent = "重みの上限を保存しました。";
  } catch (error) {
    console.error(error);
    memberMessage.textContent = "上限の保存に失敗しました：" + error.message;
  }
}

// ---------- 重みの上限 ----------

// そのメンバーが担当で、まだ完了していない課題の重みの合計（exceptTaskId の課題は除く）
function loadOf(uid, exceptTaskId = null) {
  return currentTasks
    .filter((task) => task.assigneeId === uid && statusOf(task) !== "done" && task.id !== exceptTaskId)
    .reduce((sum, task) => sum + weightOf(task), 0);
}

// 重み addWeight を足すと上限を超えるなら、表示用のメッセージを返す（超えなければ null）
function overLimitMessage(uid, addWeight, exceptTaskId = null) {
  const team = currentTeam();
  const limit = weightLimitOf(team, uid);
  if (limit === null) return null;
  const total = loadOf(uid, exceptTaskId) + addWeight;
  if (total <= limit) return null;
  const name = team.memberNames?.[uid] ?? "担当者";
  return `${name} さんの重みが上限を超えます（${total} / 上限 ${limit}）。`;
}

// 課題一覧の右上：自分の重み／上限
function renderCapacity() {
  const team = currentTeam();
  if (!team || !currentUser) return;
  const load = loadOf(currentUser.uid);
  const limit = weightLimitOf(team, currentUser.uid);
  myWeight.textContent = load;
  myLimit.textContent = limit ?? "なし";
  capacityFill.style.width = limit ? Math.min(100, (load / limit) * 100) + "%" : "0";
  capacity.classList.toggle("over", limit !== null && load > limit);
}

// 割り振りフォーム：選んだ担当者の重み
function renderAssigneeLoad() {
  const team = currentTeam();
  const uid = assigneeSelect.value;
  if (!team || !uid) {
    assigneeLoad.textContent = "";
    return;
  }
  const limit = weightLimitOf(team, uid);
  const now = loadOf(uid);
  const after = now + Number(weightSelect.value || 1);
  const over = limit !== null && after > limit;
  assigneeLoad.textContent =
    `担当者の重み：いま ${now} → 登録後 ${after}（上限 ${limit ?? "なし"}）` + (over ? "　上限を超えるため割り振れません" : "");
  assigneeLoad.classList.toggle("over", over);
}

async function changeRole(teamId, uid, makeAdmin) {
  memberMessage.textContent = "変更しています…";
  try {
    await setAdmin(teamId, uid, makeAdmin);
    memberMessage.textContent = "権限を変更しました。";
  } catch (error) {
    console.error(error);
    memberMessage.textContent = "権限の変更に失敗しました：" + error.message;
  }
}

async function submitTeam(event) {
  event.preventDefault();
  const name = teamNameInput.value.trim();
  if (!name) {
    teamMessage.textContent = "チーム名を入力してください。";
    return;
  }

  teamSubmit.disabled = true;
  teamMessage.textContent = "作成中…";
  try {
    preferredTeamId = await createTeam(currentUser, name);
    onTeamsChanged(teams);
    teamForm.reset();
    teamMessage.textContent = `「${name}」を作成しました。招待 URL をメンバーに送ってください。`;
  } catch (error) {
    console.error(error);
    teamMessage.textContent = "作成に失敗しました：" + error.message;
  } finally {
    teamSubmit.disabled = false;
  }
}

async function copyInviteUrl() {
  try {
    await navigator.clipboard.writeText(inviteUrlInput.value);
    inviteCopyMessage.textContent = "コピーしました。";
  } catch {
    inviteUrlInput.select();
    inviteCopyMessage.textContent = "選択した URL をコピーしてください。";
  }
}

// ---------- 課題 ----------

async function submitTask(event) {
  event.preventDefault();
  if (!currentUser || !selectedTeamId) return;

  const title = titleInput.value.trim();
  if (!title) {
    formMessage.textContent = "タイトルを入力してください。";
    return;
  }
  const deadline = normalizeDeadline(deadlineInput.value);
  if (deadlineInput.value && !deadline) {
    formMessage.textContent = "期限は正しい日付を入力してください。";
    return;
  }

  const assigneeId = assigneeSelect.value;
  const over = overLimitMessage(assigneeId, Number(weightSelect.value));
  if (over) {
    formMessage.textContent = over + "重みを下げるか、別のメンバーに割り振ってください。";
    return;
  }

  taskSubmit.disabled = true;
  formMessage.textContent = "登録中…";
  try {
    const team = currentTeam();
    await addTask(selectedTeamId, currentUser, {
      title,
      memo: memoInput.value.trim(),
      deadline,
      assigneeId,
      assigneeName: team.memberNames?.[assigneeId] ?? "",
      weight: Number(weightSelect.value),
    });
    taskForm.reset();
    weightSelect.value = "1";
    formMessage.textContent = "登録しました。";
  } catch (error) {
    console.error(error);
    formMessage.textContent = "登録に失敗しました：" + error.message;
  } finally {
    taskSubmit.disabled = false;
  }
}

// ---------- 看板ボード ----------

function renderTasks(tasks) {
  currentTasks = tasks;
  renderNotifications(taskNotification, tasks);
  board.replaceChildren(
    ...STATUSES.map((status, index) => {
      const columnTasks = tasks.filter((task) => statusOf(task) === status.id);

      const column = document.createElement("div");
      column.className = "board-column";
      column.dataset.status = status.id;

      const heading = document.createElement("h3");
      heading.className = "column-title";
      heading.textContent = `${status.label}（${columnTasks.length}）`;

      const list = document.createElement("ul");
      list.className = "task-cards";
      list.append(...columnTasks.map((task) => renderTask(task, index)));

      // カードをこの列に落としたら状態を変える
      column.addEventListener("dragover", (event) => {
        event.preventDefault();
        column.classList.add("drop-target");
      });
      column.addEventListener("dragleave", () => column.classList.remove("drop-target"));
      column.addEventListener("drop", (event) => {
        event.preventDefault();
        column.classList.remove("drop-target");
        const taskId = event.dataTransfer.getData("text/plain");
        const task = tasks.find((t) => t.id === taskId);
        if (task && statusOf(task) !== status.id) moveTask(task, status.id);
      });

      column.append(heading, list);
      return column;
    })
  );
  listMessage.textContent = tasks.length === 0 ? "まだ課題はありません。" : "";

  renderCapacity();
  renderAssigneeLoad();
  renderMembers();
}

// 管理者はすべての課題を、一般ユーザーは自分が担当の課題を動かせる
function canMove(task) {
  return Boolean(currentUser) && (tasksAsAdmin || task.assigneeId === currentUser.uid);
}

async function moveTask(task, status) {
  if (!canMove(task)) return;
  listMessage.textContent = "";
  // 完了から戻すと重みが増えるので上限を確認する
  if (statusOf(task) === "done" && status !== "done") {
    const over = overLimitMessage(task.assigneeId, weightOf(task), task.id);
    if (over) {
      listMessage.textContent = over + "完了から戻せません。";
      return;
    }
  }
  try {
    await setTaskStatus(selectedTeamId, task.id, status);
  } catch (error) {
    console.error(error);
    listMessage.textContent = "移動に失敗しました：" + error.message;
  }
}

function renderTask(task, columnIndex) {
  const li = document.createElement("li");

  const title = document.createElement("strong");
  title.textContent = task.title;
  li.appendChild(title);

  const info = [];
  if (task.assigneeName) info.push("担当：" + task.assigneeName);
  if (task.createdByName) info.push("登録：" + task.createdByName);
  if (info.length) {
    const meta = document.createElement("span");
    meta.textContent = info.join("・");
    li.appendChild(meta);
  }

  // 重みは、管理者にはカード下のセレクトで変更でき、一般ユーザーには表示だけ
  if (!tasksAsAdmin) {
    const weight = document.createElement("span");
    weight.className = "weight-badge";
    weight.textContent = "重み " + weightOf(task);
    li.appendChild(weight);
  }

  // 完了していない課題で期限の日を過ぎていたら「期限切れ」を出す
  if (statusOf(task) !== "done" && isOverdue(task.deadline)) {
    li.classList.add("overdue");
    const overdue = document.createElement("span");
    overdue.className = "overdue-label";
    overdue.textContent = "期限切れ";
    li.prepend(overdue);
  }

  if (task.deadline) {
    const deadline = document.createElement("span");
    deadline.className = "task-deadline";
    deadline.textContent = formatDeadline(task.deadline);
    li.appendChild(deadline);
  }

  if (task.memo) {
    const memo = document.createElement("p");
    memo.textContent = task.memo;
    li.appendChild(memo);
  }

  if (canMove(task)) {
    li.draggable = true;
    li.addEventListener("dragstart", (event) => {
      event.dataTransfer.setData("text/plain", task.id);
      li.classList.add("dragging");
    });
    li.addEventListener("dragend", () => li.classList.remove("dragging"));

    // ドラッグできない端末（スマホなど）用のボタン
    const actions = document.createElement("div");
    actions.className = "card-actions";
    const prev = STATUSES[columnIndex - 1];
    const next = STATUSES[columnIndex + 1];
    if (tasksAsAdmin) actions.append(weightPicker(task));
    if (prev) actions.append(moveButton("◀ " + prev.label, () => moveTask(task, prev.id)));
    if (next) actions.append(moveButton(next.label + " ▶", () => moveTask(task, next.id)));
    li.appendChild(actions);
  }

  return li;
}

// カード上で重みを変えるセレクト
function weightPicker(task) {
  const select = document.createElement("select");
  select.className = "weight-picker";
  select.setAttribute("aria-label", "重み");
  select.append(...WEIGHTS.map((w) => new Option("重み " + w.value, w.value)));
  select.value = String(weightOf(task));
  select.addEventListener("change", async () => {
    listMessage.textContent = "";
    if (!tasksAsAdmin) return; // 重みを変えられるのは管理者だけ
    const newWeight = Number(select.value);
    const over = statusOf(task) !== "done" && overLimitMessage(task.assigneeId, newWeight, task.id);
    if (over) {
      listMessage.textContent = over + "重みを変更できません。";
      select.value = String(weightOf(task));
      return;
    }
    try {
      await setTaskWeight(selectedTeamId, task.id, newWeight);
    } catch (error) {
      console.error(error);
      listMessage.textContent = "重みの変更に失敗しました：" + error.message;
      select.value = String(weightOf(task));
    }
  });
  return select;
}

function moveButton(text, onClick) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = text;
  button.addEventListener("click", onClick);
  return button;
}
