// iPhones only play a video when they can ask for it in pieces, and Cloudflare
// Pages always sends the whole file. This cuts out the piece that was asked for.
export async function onRequestGet({ request, next }) {
  const whole = await next();
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("Range") || "");
  if (whole.status !== 200) return whole;

  const headers = new Headers(whole.headers);
  headers.set("Accept-Ranges", "bytes");
  if (!range || (!range[1] && !range[2])) {
    return new Response(whole.body, { headers });
  }

  const file = await whole.arrayBuffer();
  const size = file.byteLength;
  // "bytes=-500" means the last 500 bytes
  const start = range[1] ? Number(range[1]) : Math.max(size - Number(range[2]), 0);
  const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
  if (start > end) {
    return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
  }
  headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
  headers.set("Content-Length", String(end - start + 1));
  return new Response(file.slice(start, end + 1), { status: 206, headers });
}
