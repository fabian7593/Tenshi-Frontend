/**
 * Saves a file a route of the web answered, with the name the backend gave it. Browser only. Used by the reports and by
 * the files of the AI.
 */

/** The name of a `Content-Disposition`: the real one (`filename*`, with its accents), else the plain one, else [fallback]. */
export function fileNameOf(disposition: string | null, fallback: string): string {
  const real = /filename\*=UTF-8''([^;]{1,900})/i.exec(disposition ?? "")?.[1];
  if (real !== undefined) {
    try {
      // Nothing a name of a file should not have
      const name = decodeURIComponent(real).replace(/[\u0000-\u001f"\\/:*?<>|]/g, "_");
      if (name !== "") return name.slice(0, 200);
    } catch {
      // Badly written: the plain one
    }
  }
  return /filename="([^"\\/:*?<>|]{1,150})"/.exec(disposition ?? "")?.[1] ?? fallback;
}

/** Hands the body of [response] to the browser as a file. */
export async function saveResponse(response: Response, fallback: string): Promise<void> {
  saveBlob(
    await response.blob(),
    fileNameOf(response.headers.get("content-disposition"), fallback),
  );
}

/** Hands [text] to the browser as a file called [name]. */
export function saveText(text: string, name: string, type: string): void {
  saveBlob(new Blob([text], { type }), name);
}

function saveBlob(blob: Blob, name: string): void {
  const address = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = address;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  // The browser reads the file after the click: its address is let go a little later
  setTimeout(() => {
    URL.revokeObjectURL(address);
  }, 10_000);
}
