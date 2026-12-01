import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {DOMParser} from 'linkedom';
const source = await readFile(new URL('../../mail-vue/src/utils/signature.js', import.meta.url), 'utf8');
const {signatureImageSlots} = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
const html = '<html><head><title>Signature</title></head><body style="font-family:Arial"><table><tr><td><img src="cid:logo" alt="Emblem" width="44" style="height:auto" srcset="cid:old 2x" data-mce-src="cid:old"></td><td><img src="https://example.com/wordmark.png" width="174"></td></tr></table><p>Sales</p></body></html>';
const png = 'data:image/png;base64,AQID';
function withParser(callback) {
  const original = globalThis.DOMParser;
  globalThis.DOMParser = DOMParser;
  try { return callback(); } finally {
    if (original === undefined) delete globalThis.DOMParser;
    else globalThis.DOMParser = original;
  }
}
test('signature identifies a missing CID image separately from a public image', () => withParser(() => {
  assert.deepEqual(signatureImageSlots(html), [
    {index: 0, label: 'Emblem', needsUpload: true},
    {index: 1, label: 'Image 2', needsUpload: false}
  ]);
}));
test('public R2 image URLs need no upload', () => withParser(() => {
  const slots = signatureImageSlots('<html><body><img src="https://images.example.com/logo1.png" width="44"><img src="https://images.example.com/logo2.png" width="174"></body></html>');
  assert.equal(slots.length,2);
  assert.equal(slots.some(image => image.needsUpload),false);
}));
