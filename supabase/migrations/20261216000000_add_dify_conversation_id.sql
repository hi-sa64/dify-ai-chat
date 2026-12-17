/*
# Add Dify conversation id to conversations

1. Plain-English explanation
Dify keeps the conversation history on its side and identifies it with its
own conversation_id. We store that id on each local conversation so that
follow-up messages continue the same Dify conversation (keeping context).

2. Modified Tables
- `conversations`
  - `dify_conversation_id` (text, nullable) - Dify's conversation id

3. Security
- No policy changes. Existing RLS policies already cover the new column.
*/

ALTER TABLE conversations ADD COLUMN IF NOT EXISTS dify_conversation_id text;
