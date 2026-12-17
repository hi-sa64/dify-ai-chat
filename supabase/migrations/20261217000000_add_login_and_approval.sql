/*
# ログインと承認制の追加

- profiles: 利用者の一覧。最初に登録した人が管理者になり、以降の人は管理者の承認待ちになる。
- conversations.user_id: チャットの持ち主。既存のチャットは持ち主なし(NULL)のまま残り、画面には表示されない。
- 未ログインでのアクセスを禁止し、承認済みの本人だけが自分のチャットを読み書きできるようにする。
- 既存データの削除は行わない。
*/

-- 1. 利用者の一覧
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text,
  is_admin boolean NOT NULL DEFAULT false,
  approved boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.profiles FROM anon, authenticated;
GRANT SELECT ON public.profiles TO authenticated;

-- 既にアカウントがある場合は、承認待ちとして登録する
INSERT INTO public.profiles (id, email)
SELECT id, email FROM auth.users
ON CONFLICT (id) DO NOTHING;

-- 2. 登録時に profiles を作る。管理者がまだいなければ、その人を管理者にする
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  first_admin boolean;
BEGIN
  -- 同時に登録されても管理者が2人にならないようにする
  PERFORM pg_catalog.pg_advisory_xact_lock(720261217);
  first_admin := NEW.email IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM public.profiles WHERE is_admin);
  INSERT INTO public.profiles (id, email, is_admin, approved)
  VALUES (NEW.id, NEW.email, first_admin, first_admin)
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS on_auth_user_created_profile ON auth.users;
CREATE TRIGGER on_auth_user_created_profile
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 3. 権限の確認に使う関数
-- 承認済みなら自分のID、そうでなければ NULL を返す
CREATE OR REPLACE FUNCTION public.approved_user_id()
RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT id FROM public.profiles WHERE id = auth.uid() AND approved;
$$;
REVOKE ALL ON FUNCTION public.approved_user_id() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.approved_user_id() TO authenticated;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin AND approved
  );
$$;
REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

-- 管理者だけが、管理者以外の人の承認・取り消しをできる
CREATE OR REPLACE FUNCTION public.set_member_approval(member_id uuid, approve boolean)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'not allowed' USING ERRCODE = '42501';
  END IF;
  UPDATE public.profiles SET approved = approve
  WHERE id = member_id AND NOT is_admin;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'member not found';
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.set_member_approval(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_member_approval(uuid, boolean) TO authenticated;

DROP POLICY IF EXISTS "select_own_or_admin_profiles" ON public.profiles;
CREATE POLICY "select_own_or_admin_profiles" ON public.profiles FOR SELECT
TO authenticated USING (id = (SELECT auth.uid()) OR (SELECT public.is_admin()));

-- 4. チャットに持ち主を付ける
ALTER TABLE public.conversations
  ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.conversations ALTER COLUMN user_id SET DEFAULT auth.uid();
CREATE INDEX IF NOT EXISTS idx_conversations_user_id
  ON public.conversations (user_id, updated_at DESC);

-- 5. 「誰でも読み書きできる」以前のルールをすべて外す
DO $$
DECLARE
  p record;
BEGIN
  FOR p IN
    SELECT policyname, tablename FROM pg_policies
    WHERE schemaname = 'public' AND tablename IN ('conversations', 'messages')
  LOOP
    EXECUTE format('DROP POLICY %I ON public.%I', p.policyname, p.tablename);
  END LOOP;
END;
$$;

ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.conversations, public.messages FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.conversations TO authenticated;
GRANT SELECT, INSERT ON public.messages TO authenticated;

-- 6. 承認済みの本人だけが、自分のチャットを使える
CREATE POLICY "own_conversations" ON public.conversations FOR ALL
TO authenticated
USING (user_id = (SELECT public.approved_user_id()))
WITH CHECK (user_id = (SELECT public.approved_user_id()));

CREATE POLICY "select_own_messages" ON public.messages FOR SELECT
TO authenticated USING (EXISTS (
  SELECT 1 FROM public.conversations c
  WHERE c.id = conversation_id AND c.user_id = (SELECT public.approved_user_id())
));

CREATE POLICY "insert_own_messages" ON public.messages FOR INSERT
TO authenticated WITH CHECK (EXISTS (
  SELECT 1 FROM public.conversations c
  WHERE c.id = conversation_id AND c.user_id = (SELECT public.approved_user_id())
));
