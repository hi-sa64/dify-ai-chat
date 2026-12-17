# AIチャット

Dify で作成したチャットボットと会話できる、日本語の Web アプリです。管理者が承認した人だけが利用できます。

## 主な機能

- Dify のチャットボットとの会話(会話の文脈を引き継ぎます)
- チャット履歴の保存・再表示・削除
- メールアドレスとパスワードによる登録・ログイン
- 管理者による利用者の承認と取り消し
- 自分のチャットだけが見えるアクセス制御

## 仕組み

```
ブラウザ (React) ─┬─ Supabase Auth / Database … ログイン、チャット履歴
                  └─ Supabase Edge Function「chat」─ Dify API (/v1/chat-messages)
```

- Dify の APIキーは Edge Function のシークレットだけに保存し、ブラウザには渡しません。
- Edge Function は、ログイン済みで承認された利用者かどうかを毎回確認します。
- Dify にはメールアドレスを送らず、利用者ごとのIDだけを渡します。

使用技術: React / TypeScript / Vite / Tailwind CSS / Supabase / Dify

## 主なファイル

| ファイル | 役割 |
|---|---|
| `src/App.tsx` | チャット画面 |
| `src/components/AuthGate.tsx` | ログイン・承認待ちの画面 |
| `src/components/MembersPanel.tsx` | メンバー管理(管理者用) |
| `src/lib/chatApi.ts` | Edge Function の呼び出し |
| `supabase/functions/chat/index.ts` | Dify との連携 |
| `supabase/migrations/` | データベースの定義とアクセス制御 |

## セットアップ

Node.js と Supabase のプロジェクト、Dify アプリの APIキーが必要です。

1. パッケージをインストールし、`.env.example` を `.env` という名前でコピーして値を入れます。

   ```
   npm install
   ```

2. Supabase にデータベースの定義、シークレット、Edge Function を反映します。

   ```
   npx supabase login
   npx supabase link --project-ref <project-ref>
   npx supabase db push
   npx supabase secrets set DIFY_API_KEY=<Dify の APIキー>
   npx supabase functions deploy chat
   ```

   Dify をセルフホストしている場合は、`DIFY_API_URL` に `https://<host>/v1` も設定します。

3. 起動します。

   ```
   npm run dev
   ```

**最初に登録した人が管理者になります。** 公開する前に、必ず自分のアカウントを登録してください。

## 確認用コマンド

```
npm run typecheck
npm run lint
npm run build
```

## 現在の制限

- パスワードの再設定機能はありません。
- 利用者ごとの利用回数の制限はありません。

## 注意

APIキーや `.env` はコミットしないでください。
