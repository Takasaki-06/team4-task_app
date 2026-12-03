// Firebase コンソール → プロジェクトの設定 → マイアプリ（ウェブアプリ）に表示される値に置き換える。
// この値はブラウザに配信される前提の公開情報なので、リポジトリに入れて問題ない。
// データの保護は Firestore のセキュリティルール（firestore.rules）で行う。
export const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_PROJECT_ID.firebaseapp.com",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_PROJECT_ID.firebasestorage.app",
  messagingSenderId: "YOUR_SENDER_ID",
  appId: "YOUR_APP_ID",
};
