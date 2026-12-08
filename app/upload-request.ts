'use client';

import type { DuplicateCheck } from '@/lib/model';

/** Bound a stalled upload so the remaining files can continue. */
export function uploadWork(form: FormData, onProgress: (progress: number) => void, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) { reject(new Error('已取消')); return; }
    const xhr = new XMLHttpRequest();
    const abort = () => xhr.abort();
    const finish = (error?: Error) => {
      signal.removeEventListener('abort', abort);
      if (error) reject(error);
      else resolve();
    };
    xhr.open('POST', '/api/admin/works');
    xhr.timeout = 120_000;
    xhr.upload.onprogress = event => {
      if (event.lengthComputable) onProgress(Math.round(event.loaded / event.total * 100));
    };
    xhr.onload = () => {
      let result: Partial<DuplicateCheck> & { error?: string };
      try { result = JSON.parse(xhr.responseText); }
      catch { finish(new Error('上传响应异常，可以单独重试')); return; }
      if (xhr.status >= 200 && xhr.status < 300) finish();
      else finish(new Error(result?.duplicate && result.work
        ? `已存在：${result.work.title}${result.work.deleted_at ? '（回收站）' : ''}`
        : result?.error || '上传失败，可以单独重试'));
    };
    xhr.onerror = () => finish(new Error('网络中断，可以单独重试'));
    xhr.ontimeout = () => finish(new Error('上传超时，可以单独重试；其余文件会继续上传'));
    xhr.onabort = () => finish(new Error('已取消'));
    signal.addEventListener('abort', abort, { once: true });
    try { xhr.send(form); }
    catch (error) { finish(error instanceof Error ? error : new Error('上传未能开始，可以单独重试')); }
  });
}
