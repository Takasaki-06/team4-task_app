# 概要
- テーマ
  「学生チーム団体のための課題管理アプリ」

- ユーザー(ペルソナ)
  IT学生4～5人程度のチーム

- プロダクトゴール
  「学生のチームがチームの課題の解決のために使用し、期限切れのタスクが週に一つも発生しないようにするアプリ」

# チーム詳細
- チーム名
  ゆるやかインターネット

- 担当
  - 山田：SM
  - 髙﨑：PO
  - 熊本・緒方：開発

# 技術構成
| 区分 | 使用技術 |
|---|---|
| 画面 | HTML / CSS / JavaScript（フレームワークなし、ES モジュール） |
| データベース | Firebase Cloud Firestore |
| Firebase SDK | Firebase JavaScript SDK v13（CDN から読み込み、npm は不使用） |
| 公開（予定） | GitHub Pages など静的サイトのホスティング |

ビルドツールやサーバーサイドのプログラムはありません。ブラウザから直接 Firestore にデータを読み書きし、複数の端末で同じ課題を共有します。

## ファイル構成
- `index.html`：画面
- `css/style.css`：デザイン（まだ空）
- `js/app.js`：課題の登録・一覧表示の処理
- `js/firebase-config.js`：Firebase の接続設定
- `firestore.rules`：Firestore のセキュリティルール

# Firebase について
## 使っている機能
- **Cloud Firestore**：課題データの保存先です。`onSnapshot` でリアルタイムに監視しているので、別の端末で登録した課題もすぐ一覧に反映されます。
- 無料プラン（Spark）の範囲で使っています。

## データ構造
`tasks` コレクションに、課題1件につき1つのドキュメントを保存します。

| フィールド | 型 | 内容 |
|---|---|---|
| `title` | string | 課題のタイトル（必須、100文字まで） |
| `memo` | string | メモ（1000文字まで、空でもよい） |
| `createdAt` | timestamp | 登録日時（サーバー側の時刻） |

## セキュリティルール
`firestore.rules` で次のように制限しています。
- 課題の読み取りと、上の形式に合った課題の追加だけを許可
- 課題の編集・削除は不可

まだログイン機能がないため、アプリの URL を知っている人は誰でも課題を見たり追加したりできます。ユーザーごとに課題を分ける機能（issue #4）を作るときに、Firebase Authentication と組み合わせて制限を強めます。

ルールを変更したときは、`firestore.rules` を更新したうえで、Firebase コンソールの「Firestore Database → ルール」にも同じ内容を貼り付けて公開してください。

## 接続設定（`js/firebase-config.js`）
- Firebase コンソールの「プロジェクトの設定 → マイアプリ」に表示される `firebaseConfig` の値です。
- この値はブラウザに配信される前提の公開情報なので、GitHub に push して問題ありません。データはセキュリティルールで守ります。
- 一方、**サービスアカウントの秘密鍵（`.json`）は管理者権限を持つので、絶対に push しないでください。**

## Firebase の準備（新しくプロジェクトを作る場合）
1. [Firebase コンソール](https://console.firebase.google.com/)でプロジェクトを作る
2. 「構築 → Firestore Database」でデータベースを作る（本番環境モード、ロケーションは `asia-northeast1`）
3. 「ルール」タブに `firestore.rules` の中身を貼り付けて公開する
4. 「プロジェクトの設定 → マイアプリ」でウェブアプリ（`</>`）を追加し、表示された `firebaseConfig` の値を `js/firebase-config.js` に貼り付ける

チームの Firebase コンソールに入るには、プロジェクトの管理者に「プロジェクトの設定 → ユーザーと権限」からメンバーとして追加してもらってください。

# 開発環境のセットアップ
## ローカルで動かす
ES モジュールを使っているため、`index.html` をダブルクリックで開くのではなく、ローカルサーバー経由で開いてください。
- VS Code の拡張機能「Live Server」で `index.html` を開く
- または `npx serve .` を実行して表示された URL を開く

## 他の端末から使う
GitHub Pages などで公開すると、スマホや他のメンバーの PC からも同じ URL で使えます。
