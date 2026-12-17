// チームのデータ操作（作成・参加・自分のチーム一覧）
import {
  collection,
  doc,
  addDoc,
  getDoc,
  updateDoc,
  query,
  where,
  onSnapshot,
  arrayUnion,
  arrayRemove,
  deleteField,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { db } from "./firebase.js";

const teamsRef = () => collection(db, "teams");

export function displayNameOf(user) {
  return user.displayName || user.email || "名前なし";
}

// 自分が参加しているチームの一覧をリアルタイムで受け取る
export function watchMyTeams(user, onChange, onError) {
  const myTeams = query(teamsRef(), where("memberIds", "array-contains", user.uid));
  // 作成・参加の直後はサーバーへの保存が終わる前に一覧が更新されるため、
  // 保存が終わるまで待ってから知らせる（先に課題を読みに行くと権限エラーになる）
  return onSnapshot(
    myTeams,
    { includeMetadataChanges: true },
    (snapshot) => {
      if (snapshot.metadata.hasPendingWrites) return;
      const teams = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      teams.sort((a, b) => a.name.localeCompare(b.name, "ja"));
      onChange(teams);
    },
    onError
  );
}

// チームを作る（作った人が最初のメンバーになる）
export async function createTeam(user, name) {
  const ref = await addDoc(teamsRef(), {
    name,
    ownerId: user.uid,
    memberIds: [user.uid],
    adminIds: [user.uid],
    memberNames: { [user.uid]: displayNameOf(user) },
    createdAt: serverTimestamp(),
  });
  return ref.id;
}

// 招待 URL のチーム ID からチームを読む（見つからなければ null）
export async function getTeam(teamId) {
  const snapshot = await getDoc(doc(db, "teams", teamId));
  return snapshot.exists() ? { id: snapshot.id, ...snapshot.data() } : null;
}

// 招待されたチームに自分を追加する
export async function joinTeam(user, teamId) {
  await updateDoc(doc(db, "teams", teamId), {
    memberIds: arrayUnion(user.uid),
    [`memberNames.${user.uid}`]: displayNameOf(user),
  });
}

// 管理者かどうか（作成者は常に管理者。以前に作ったチームは adminIds が無い）
export function isAdmin(team, uid) {
  return Boolean(team) && (team.ownerId === uid || (team.adminIds ?? []).includes(uid));
}

// メンバーを管理者にする／一般ユーザーに戻す（管理者だけができる）
export async function setAdmin(teamId, uid, makeAdmin) {
  await updateDoc(doc(db, "teams", teamId), {
    adminIds: makeAdmin ? arrayUnion(uid) : arrayRemove(uid),
  });
}

// 1人が持てる重みの上限（WEIGHT_LIMIT_MAX まで。上限なしは null）
export const WEIGHT_LIMIT_MAX = 30;
export function weightLimitOf(team, uid) {
  const limit = team?.weightLimits?.[uid];
  return Number.isInteger(limit) ? limit : null;
}

// メンバーの重みの上限を決める（null なら上限なしに戻す）。誰が決められるかの区分けは今後
export async function setWeightLimit(teamId, uid, limit) {
  await updateDoc(doc(db, "teams", teamId), {
    [`weightLimits.${uid}`]: limit === null ? deleteField() : limit,
  });
}

// 招待 URL を作る（このページの URL に ?join=チームID を付ける）
export function inviteUrlOf(teamId) {
  const url = new URL(location.href);
  url.search = "";
  url.hash = "";
  url.searchParams.set("join", teamId);
  return url.toString();
}
