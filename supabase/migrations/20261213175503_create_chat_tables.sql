/*
# Create chat tables (conversations + messages)

1. Plain-English explanation
This migration creates the storage for a chatbot web app: every conversation
(the "chat thread" shown in the sidebar) and every message inside it
(user messages and the AI's replies) is stored permanently so users can
close the app, come back later, and see their full history.

2. New Tables
- `conversations`
  - `id` (uuid, primary key, auto-generated)
  - `title` (text, not null) - the name shown in the sidebar list
  - `created_at` (timestamptz) - when the conversation was started
  - `updated_at` (timestamptz) - bumped whenever a new message is added
- `messages`
  - `id` (uuid, primary key, auto-generated)
  - `conversation_id` (uuid, not null) - links each message to its conversation; deleted when the conversation is deleted
  - `role` (text, not null, check: 'user' | 'assistant') - who wrote the message
  - `content` (text, not null) - the message text
  - `created_at` (timestamptz) - when the message was written

3. Modified Tables
- None. This is the initial schema for the chat feature.

4. Security
- Row Level Security is ENABLED on both tables.
- This app has no sign-in screen, so it runs as the `anon` role for its
  entire lifetime. The data is intentionally shared/single-tenant, so the
  policies allow `anon` (and `authenticated`, for safety) full CRUD:
  - `anon_select_conversations` / `anon_select_messages` (SELECT, USING true)
  - `anon_insert_conversations` / `anon_insert_messages` (INSERT, WITH CHECK true)
  - `anon_update_conversations` (UPDATE, for renaming chats)
  - `anon_delete_conversations` / `anon_delete_messages` (DELETE, for removing chats)
- Explicit GRANTs are added for `anon` and `authenticated` so the Data API
  can reach the tables (inserts return rows, so SELECT is granted too).

5. Important notes
- `ON DELETE CASCADE` on `messages.conversation_id` ensures deleting a
  conversation also removes its messages without orphaned rows.
- Indexes on `messages.conversation_id` keep per-conversation history fast.
- No destructive operations; safe to re-run on an empty database.
*/

CREATE TABLE IF NOT EXISTS conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL DEFAULT '新しいチャット',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user', 'assistant')),
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_messages_conversation_id ON messages (conversation_id, created_at);
CREATE INDEX IF NOT EXISTS idx_conversations_updated_at ON conversations (updated_at DESC);

ALTER TABLE conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON conversations TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON messages TO anon, authenticated;

DROP POLICY IF EXISTS "anon_select_conversations" ON conversations;
CREATE POLICY "anon_select_conversations" ON conversations FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "anon_insert_conversations" ON conversations;
CREATE POLICY "anon_insert_conversations" ON conversations FOR INSERT
TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "anon_update_conversations" ON conversations;
CREATE POLICY "anon_update_conversations" ON conversations FOR UPDATE
TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "anon_delete_conversations" ON conversations;
CREATE POLICY "anon_delete_conversations" ON conversations FOR DELETE
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "anon_select_messages" ON messages;
CREATE POLICY "anon_select_messages" ON messages FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "anon_insert_messages" ON messages;
CREATE POLICY "anon_insert_messages" ON messages FOR INSERT
TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "anon_update_messages" ON messages;
CREATE POLICY "anon_update_messages" ON messages FOR UPDATE
TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "anon_delete_messages" ON messages;
CREATE POLICY "anon_delete_messages" ON messages FOR DELETE
TO anon, authenticated USING (true);