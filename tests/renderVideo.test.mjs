import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {removeTemporaryFrames} from '../server/renderVideo.mjs';

test('temp frame cleanup never throws, even when rm keeps failing (e.g. OneDrive file locks)', async (t) => {
  t.mock.method(fs, 'rm', async () => {
    const error = new Error("EPERM: operation not permitted, rmdir 'C:\\fake\\runtime\\jobs\\x\\frames'");
    error.code = 'EPERM';
    throw error;
  });

  // A stuck cleanup must never bubble up and fail an otherwise-completed
  // render — regression test for the "A renderização falhou" bug caused by
  // a plain `await fs.rm(...)` inside renderVoiceOrbVideo's finally block.
  await assert.doesNotReject(() => removeTemporaryFrames('C:\\fake\\runtime\\jobs\\x\\frames'));
});

test('temp frame cleanup resolves normally when rm succeeds', async (t) => {
  t.mock.method(fs, 'rm', async () => undefined);
  await assert.doesNotReject(() => removeTemporaryFrames('C:\\fake\\runtime\\jobs\\y\\frames'));
});
