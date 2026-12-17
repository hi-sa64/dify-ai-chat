# Project memory

## Product intent & audience

- チャットボットWEBアプリ（日本語ユーザー向け）。AIが日本語で応答するチャットUI。
- 会話履歴の保存・再表示、複数チャット管理が中核機能。

## Brand personality & voice

- 親しみやすく実用的な会話型アシスタント。日本語での応答を想定。

## Visual design & UX direction

- 左サイドバーに過去チャット一覧、「新しいチャット」ボタン、チャット削除機能。
- チャット形式のメイン画面、Enter送信 / Shift+Enter改行。
- 初期表示時にクリック可能な質問候補（サジェストチップ）を提示。
- レスポンシブ対応（モバイル含む）。Tailwind + lucide-react のスタック。

## Decisions, constraints & rationale

- スタック: Vite + React (JSX), Tailwind, lucide-react, `@/` パスエイリアス。詳細なグローバル指示は `.bolt/prompt` 参照。
- AIは Anthropic (Claude) を使用。Supabase Edge Function 経由で呼び出し（サンドボックスのプロキシ経由ルートを採用。Edge Function から Anthropic への直接呼び出しは認証キー伝播の問題があった）。
- プロキシURLとキーは Edge Function のシークレットとして保存（キー自体はメモリに残さない。secure storage を使用）。
- 会話履歴は Supabase データベースに自動保存。
- 既知の状態: コード側は完成済みだが、サーバー側への認証キー反映待ちの間は「AI service is not configured」エラーが表示される。キー反映後はそのまま動作する見込み。

## Open questions & assumptions

- Anthropic キーがサーバー側に反映され、プレビューで正常応答するか未確認。
- AI応答のストリーミング対応やモデル指定の要否は未決。
- ユーザー認証（チャット履歴のユーザー別管理）は現時点で未導入・要否未確認。