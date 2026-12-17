// Dify Chat API との連携用 Edge Function
//
// 必要なシークレット (supabase secrets set ...):
//   DIFY_API_KEY  : Dify アプリの API キー (app-xxxxxxxx)
//   DIFY_API_URL  : 任意。既定値は https://api.dify.ai/v1 (セルフホストの場合は http(s)://<host>/v1)
//
// ログイン済みで、管理者に承認された人だけが利用できる。
// Dify にはメールアドレスを送らず、利用者ごとのIDだけを渡す。
//
// リクエスト:  { query: string, difyConversationId?: string | null, inputs?: object }
// レスポンス:  { reply: string, difyConversationId: string, messageId: string | null }

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, X-Client-Info, Apikey",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

class DifyError extends Error {
  constructor(public status: number, public code: string | undefined, message: string) {
    super(message);
  }
}

type DifyResult = { answer: string; conversationId: string; messageId: string | null };

/**
 * Dify の chat-messages を streaming モードで呼び出し、回答を組み立てて返す。
 * (Agent 型アプリは blocking モード非対応のため、どのアプリ種別でも動く streaming を使う)
 */
async function callDify(params: {
  baseUrl: string;
  apiKey: string;
  user: string;
  query: string;
  conversationId: string;
  inputs: Record<string, unknown>;
}): Promise<DifyResult> {
  const res = await fetch(`${params.baseUrl}/chat-messages`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${params.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      inputs: params.inputs,
      query: params.query,
      response_mode: "streaming",
      conversation_id: params.conversationId,
      user: params.user,
    }),
  });

  if (!res.ok || !res.body) {
    let code: string | undefined;
    let message = `Dify request failed (${res.status})`;
    try {
      const data = await res.json();
      code = data?.code;
      if (data?.message) message = data.message;
    } catch {
      /* ignore */
    }
    throw new DifyError(res.status, code, message);
  }

  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  let answer = "";
  let conversationId = params.conversationId;
  let messageId: string | null = null;

  const handleEvent = (raw: string) => {
    const dataLines = raw
      .split("\n")
      .filter((l) => l.startsWith("data:"))
      .map((l) => l.slice(5).trimStart());
    if (dataLines.length === 0) return;

    let evt: Record<string, unknown>;
    try {
      evt = JSON.parse(dataLines.join("\n"));
    } catch {
      return;
    }

    if (typeof evt.conversation_id === "string" && evt.conversation_id) {
      conversationId = evt.conversation_id;
    }
    if (typeof evt.message_id === "string" && evt.message_id) {
      messageId = evt.message_id;
    }

    switch (evt.event) {
      case "message":
      case "agent_message":
        answer += typeof evt.answer === "string" ? evt.answer : "";
        break;
      case "message_replace":
        answer = typeof evt.answer === "string" ? evt.answer : answer;
        break;
      case "error":
        throw new DifyError(
          typeof evt.status === "number" ? evt.status : 502,
          typeof evt.code === "string" ? evt.code : undefined,
          typeof evt.message === "string" ? evt.message : "Dify returned an error"
        );
    }
  };

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value.replace(/\r\n/g, "\n");
    let idx: number;
    while ((idx = buffer.indexOf("\n\n")) !== -1) {
      const chunk = buffer.slice(0, idx);
      buffer = buffer.slice(idx + 2);
      handleEvent(chunk);
    }
  }
  if (buffer.trim()) handleEvent(buffer);

  return { answer: answer.trim(), conversationId, messageId };
}

/** 承認済みの利用者ならIDを返す。未承認は null、ログインが無効なら undefined。 */
async function getApprovedUserId(req: Request): Promise<string | null | undefined> {
  const authorization = req.headers.get("Authorization");
  if (!authorization) return undefined;
  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (!url || !anonKey) throw new Error("Supabase environment is not configured");

  const res = await fetch(`${url}/rest/v1/rpc/approved_user_id`, {
    method: "POST",
    headers: {
      apikey: anonKey,
      Authorization: authorization,
      "Content-Type": "application/json",
    },
    body: "{}",
  });
  if (res.status === 401 || res.status === 403) return undefined;
  if (!res.ok) throw new Error(`Approval check failed (${res.status})`);
  const id = await res.json();
  return typeof id === "string" && id ? id : null;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return json({ error: "Method not allowed" }, 405);
  }

  try {
    const userId = await getApprovedUserId(req);
    if (userId === undefined) {
      return json({ error: "ログインが必要です" }, 401);
    }
    if (userId === null) {
      return json({ error: "管理者の承認が必要です" }, 403);
    }

    const body = await req.json().catch(() => null);
    const query = typeof body?.query === "string" ? body.query.trim() : "";
    const difyConversationId =
      typeof body?.difyConversationId === "string" ? body.difyConversationId : "";
    const inputs =
      body?.inputs && typeof body.inputs === "object" && !Array.isArray(body.inputs)
        ? (body.inputs as Record<string, unknown>)
        : {};

    if (!query) {
      return json({ error: "query is required" }, 400);
    }

    const apiKey = Deno.env.get("DIFY_API_KEY");
    if (!apiKey) {
      return json({ error: "Dify API key is not configured (DIFY_API_KEY)" }, 500);
    }
    const baseUrl = (Deno.env.get("DIFY_API_URL") ?? "https://api.dify.ai/v1").replace(/\/+$/, "");
    const user = `web-${userId}`;

    let result: DifyResult;
    try {
      result = await callDify({ baseUrl, apiKey, user, query, conversationId: difyConversationId, inputs });
    } catch (err) {
      // Dify 側で会話が削除済み・別ユーザーの場合は新しい会話として再試行
      if (err instanceof DifyError && err.status === 404 && difyConversationId) {
        result = await callDify({ baseUrl, apiKey, user, query, conversationId: "", inputs });
      } else {
        throw err;
      }
    }

    if (!result.answer) {
      return json({ error: "Empty response from Dify" }, 502);
    }

    return json({
      reply: result.answer,
      difyConversationId: result.conversationId,
      messageId: result.messageId,
    });
  } catch (err) {
    if (err instanceof DifyError) {
      console.error("Dify error", err.status, err.code, err.message);
      return json({ error: err.message, code: err.code }, 502);
    }
    console.error("Unexpected error", err);
    return json({ error: "Unexpected server error" }, 500);
  }
});
