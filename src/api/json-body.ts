/** Limit the bytes actually delivered by fetch, including decompressed and chunked responses. */
export class BodyLimitError extends Error {
  constructor() {
    super('响应超过大小限制');
  }
}

export function hasJsonBody(response: Response): boolean {
  const mime = response.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase();
  return mime === 'application/json' || !!mime?.endsWith('+json');
}

export async function readLimitedJson(
  response: Response,
  maxBytes: number,
  signal?: AbortSignal
): Promise<unknown> {
  signal?.throwIfAborted();
  if (!response.body) throw new SyntaxError('响应正文为空');
  const reader = response.body.getReader();
  const cancel = () => {
    void reader.cancel().catch(() => {});
  };
  const decoder = new TextDecoder();
  let size = 0;
  let text = '';
  signal?.addEventListener('abort', cancel, { once: true });
  try {
    for (;;) {
      const { value, done } = await reader.read();
      signal?.throwIfAborted();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        cancel();
        throw new BodyLimitError();
      }
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode());
  } finally {
    signal?.removeEventListener('abort', cancel);
    reader.releaseLock();
  }
}
