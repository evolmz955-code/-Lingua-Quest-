// endpoints/widget/chat/upload_POST.ts
//
// Presign an attachment upload for a widget end-user (screenshots, PDFs). Same
// flow as chat/upload with the widget JWT as the gate. Rate-limit alongside
// widget/chat/send — presigns are cheap but not free.
import { schema, OutputType } from "./upload_POST.schema";
import superjson from "superjson";
import { getWidgetPrincipal, NotAuthenticatedWidgetError } from "../../../helpers/widgetSession";
import { handleWidgetCors } from "../../../helpers/widgetCors";
import { mintAttachmentUpload } from "../../../helpers/agentAttachments";

// Lets a cross-origin embed's preflight (OPTIONS) reach handleWidgetCors below;
// without it the platform answers every OPTIONS itself, with no CORS headers.
export const flootPreflight = true;

export async function handle(request: Request): Promise<Response> {
  const { headers, early } = handleWidgetCors(request);
  if (early) return early;
  try {
    const widget = await getWidgetPrincipal(request);
    const input = schema.parse(superjson.parse(await request.text()));
    const minted = await mintAttachmentUpload({
      principal: { kind: "widget", key: widget.key },
      filename: input.filename,
      contentType: input.contentType,
      sizeBytes: input.sizeBytes,
    });
    if (!minted.ok) {
      return new Response(superjson.stringify({ error: minted.error }), { status: 400, headers });
    }
    const output: OutputType = {
      presignedUrl: minted.presignedUrl,
      url: minted.url,
      storageFilename: minted.storageFilename,
      expiresAt: new Date(minted.expiresAt),
    };
    return new Response(superjson.stringify(output satisfies OutputType), { headers });
  } catch (error) {
    const status = error instanceof NotAuthenticatedWidgetError ? 401 : 400;
    return new Response(
      superjson.stringify({ error: error instanceof Error ? error.message : "An error occurred" }),
      { status, headers },
    );
  }
}
