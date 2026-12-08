import test from 'node:test';
import assert from 'node:assert/strict';
import { reorderAlbumWorks } from '../lib/album-order';
import { uploadWork } from '../app/upload-request';

test('album drag ordering keeps every work once and ignores self or external drops', () => {
  const ids = ['first', 'second', 'third', 'last'];
  assert.deepEqual(reorderAlbumWorks(ids, 'last', 'second'), ['first', 'last', 'second', 'third']);
  assert.deepEqual(reorderAlbumWorks(ids, 'first', 'last'), ['second', 'third', 'first', 'last']);
  assert.equal(reorderAlbumWorks(ids, 'first', 'first'), ids);
  assert.equal(reorderAlbumWorks(ids, '', 'second'), ids);
  assert.equal(reorderAlbumWorks(ids, 'external', 'second'), ids);
  assert.equal(reorderAlbumWorks(ids, 'first', 'missing'), ids);
  assert.deepEqual(ids, ['first', 'second', 'third', 'last']);
});

test('stalled uploads reject and release their cancellation listener; later uploads still succeed', async () => {
  const original = globalThis.XMLHttpRequest;
  const requests: FakeRequest[] = [];
  class FakeRequest {
    upload: { onprogress?: (event: ProgressEvent) => void } = {};
    timeout = 0;
    status = 200;
    responseText = '{}';
    abortCount = 0;
    ontimeout?: () => void;
    onload?: () => void;
    onabort?: () => void;
    open() {}
    send() { requests.push(this); }
    abort() { this.abortCount++; this.onabort?.(); }
  }
  globalThis.XMLHttpRequest = FakeRequest as unknown as typeof XMLHttpRequest;
  try {
    const firstController = new AbortController();
    const stalled = uploadWork(new FormData(), () => {}, firstController.signal);
    assert.equal(requests[0].timeout, 120_000);
    requests[0].ontimeout!();
    await assert.rejects(stalled, /上传超时/);
    firstController.abort();
    assert.equal(requests[0].abortCount, 0);
    const next = uploadWork(new FormData(), () => {}, new AbortController().signal);
    requests[1].onload!();
    await next;
    const stoppedController = new AbortController();
    const stopped = uploadWork(new FormData(), () => {}, stoppedController.signal);
    stoppedController.abort();
    await assert.rejects(stopped, /已取消/);
  } finally { globalThis.XMLHttpRequest = original; }
});
