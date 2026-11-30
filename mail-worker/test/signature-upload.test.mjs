import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {DOMParser} from 'linkedom';
const source = await readFile(new URL('../../mail-vue/src/utils/signature.js', import.meta.url), 'utf8');
const {signatureImageSlots, setSignatureImage} = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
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
test('replacing one logo preserves layout, body styling and the other logo', () => withParser(() => {
  const replaced = setSignatureImage(html, 0, png);
  const documentNode = new DOMParser().parseFromString(replaced, 'text/html');
  const images = documentNode.body.querySelectorAll('img');
  assert.equal(images[0].getAttribute('src'), png);
  assert.equal(images[0].getAttribute('width'), '44');
  assert.equal(images[0].hasAttribute('srcset'), false);
  assert.equal(images[0].hasAttribute('data-mce-src'), false);
  assert.equal(images[1].getAttribute('src'), 'https://example.com/wordmark.png');
  assert.equal(documentNode.body.querySelectorAll('table').length, 1);
  assert.equal(documentNode.body.getAttribute('style'), 'font-family:Arial');
  assert.equal(signatureImageSlots(replaced)[0].needsUpload, false);
}));
test('new uploaded logo appends without overwriting the signature', () => withParser(() => {
  const result = setSignatureImage(html, null, png);
  const documentNode = new DOMParser().parseFromString(result, 'text/html');
  assert.equal(documentNode.body.querySelectorAll('img').length, 3);
  assert.equal(documentNode.body.lastElementChild.getAttribute('src'), png);
  assert.equal(documentNode.body.querySelector('p').textContent, 'Sales');
}));
test('invalid replacement and unsupported image formats leave content untouched', () => withParser(() => {
  assert.throws(() => setSignatureImage(html, 99, png), /no longer exists/);
  assert.throws(() => setSignatureImage(html, 0, 'data:image/svg+xml;base64,AAAA'), /Unsupported/);
}));
