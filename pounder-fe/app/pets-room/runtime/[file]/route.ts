import { readFile } from "node:fs/promises";
import path from "node:path";

export async function GET(_: Request, context: { params: Promise<{ file: string }> }) {
  const { file } = await context.params;
  if (file !== "rive.wasm" && file !== "rive_fallback.wasm") {
    return new Response(null, { status: 404 });
  }
  const bytes = await readFile(path.join(process.cwd(), "node_modules/@rive-app/webgl2", file));
  return new Response(new Uint8Array(bytes), {
    headers: { "Content-Type": "application/wasm", "Cache-Control": "public, max-age=86400" },
  });
}
