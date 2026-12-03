// Firebase コンソール → プロジェクトの設定 → マイアプリ（ウェブアプリ）に表示される値に置き換える。
// この値はブラウザに配信される前提の公開情報なので、リポジトリに入れて問題ない。
// データの保護は Firestore のセキュリティルール（firestore.rules）で行う。
export const firebaseConfig = {
  apiKey: "AIzaSyAMTCeyPx0x4-nnNwuTcVm8OCjOLrxal90",
  authDomain: "team4-task-app.firebaseapp.com",
  projectId: "team4-task-app",
  storageBucket: "team4-task-app.firebasestorage.app",
  messagingSenderId: "765849103073",
  appId: "1:765849103073:web:8aa72a0f377f89dc23e5a0",
};
