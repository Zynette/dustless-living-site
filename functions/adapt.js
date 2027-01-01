// Runs the programs in api/ on Cloudflare Pages. They expect Vercel's
// (req, res) pair, so this builds one and passes the settings along.
export const adapt = (handler) => async ({ request, env }) => {
  const isJson = request.headers.get("Content-Type")?.includes("application/json");
  const req = {
    method: request.method,
    body: isJson ? await request.json().catch(() => null) : null,
  };
  const headers = new Headers();
  let status = 200;
  let result = null;
  const res = {
    setHeader: (name, value) => headers.set(name, value),
    status(code) {
      status = code;
      return res;
    },
    json(value) {
      result = value;
    },
  };
  await handler(req, res, env);
  return Response.json(result, { status, headers });
};
