// The app's endpoints for everything except generating meals: profile,
// settings, preferences, pantry, food search, plans and recipes.
//
// This file is the "framework" layer: it checks who is calling, reads the HTTP
// request, and hands it to routes.ts, which decides what to do. As in
// generate-meals, ctx.supabase acts as the signed-in user (row-level security
// applies) and ctx.supabaseAdmin is only for the backend-only food tables.

import { withSupabase } from "@supabase/server";
import { handle } from "./routes.ts";

Deno.serve(
  withSupabase({ auth: "user" }, async (req, ctx) => {
    const url = new URL(req.url);
    // ".../app-api/pantry/12" -> ["pantry", "12"]
    const path = url.pathname.replace(/^.*?\/app-api/, "").split("/").filter((p) => p !== "");

    let body: unknown = null;
    if (req.method !== "GET" && req.method !== "DELETE") {
      try {
        body = await req.json();
      } catch {
        return Response.json({ error: "invalid_json", message: "The request body must be JSON" }, { status: 400 });
      }
    }

    // One helper runs any database function by name, like EXECUTE IMMEDIATE on a
    // package procedure, and turns database errors into exceptions.
    const caller = (db: typeof ctx.supabase) => async (name: string, args: Record<string, unknown> = {}) => {
      const { data, error } = await db.rpc(name, args);
      if (error) throw Object.assign(new Error(`${name} failed: ${error.message}`), { code: error.code });
      return data;
    };

    try {
      const result = await handle(
        { method: req.method, path, query: url.searchParams, body },
        { asUser: caller(ctx.supabase), asBackend: caller(ctx.supabaseAdmin), now: new Date() },
      );
      return Response.json(result.body, { status: result.status });
    } catch (err) {
      console.error(err);
      return Response.json({ error: "server_error" }, { status: 500 });
    }
  }),
);
