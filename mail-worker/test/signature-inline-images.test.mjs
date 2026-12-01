import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {parseHTML} from 'linkedom';

const source = (await readFile(new URL('../src/service/att-service.js', import.meta.url), 'utf8'))
  .replace(/^import .*;?\r?$/gm, '')
  .replace('export default attService;', 'return attService;');
function service({domain = 'https://images.example.com', rows = [], object = new Uint8Array([1,2,3]).buffer} = {}) {
  let sequence = 0;
  const api = new Function('parseHTML', 'settingService', 'domainUtils', 'fileUtils', 'constant', 'uuidv4', 'attConst', 'r2Service', 'BizError', source)(
    parseHTML,
    {query: async () => ({r2Domain: domain})},
    {toOssDomain: value => value ? (value.startsWith('http') ? value : 'https://' + value).replace(/\/$/, '') : null},
    {
      base64ToFile: value => new File([Buffer.from(value.split(',')[1], 'base64')], 'image.png', {type: 'image/png'}),
      base64ToDataStr: value => value.split(',')[1],
      getBuffHash: async () => 'hash',
      getExtFileName: () => '.png'
    },
    {ATTACHMENT_PREFIX: 'attachments/'}, () => 'generated-' + (++sequence), {type: {EMBED: 1}},
    {getObj: async () => object}, class BizError extends Error {}
  );
  api.selectOneByKeys = async () => rows;
  return api;
}
const png = 'data:image/png;base64,AQID';
test('two uploaded signature logos produce matching MIME attachments and preserve dimensions', async () => {
  const result = await service({domain: null}).toImageUrlHtml({}, `<img src="${png}" width="44"><img src="${png}" style="width:174px;height:auto">`);
  assert.equal(result.imageDataList.length, 2);
  const {document} = parseHTML(result.html);
  const images = [...document.querySelectorAll('img')];
  for (const [index, image] of images.entries()) {
    assert.equal(image.getAttribute('src'), 'cid:' + result.imageDataList[index].contentId);
    assert.equal(result.imageDataList[index].content, 'AQID');
    assert.equal(result.imageDataList[index].mimeType, 'image/png');
  }
  assert.equal(images[0].getAttribute('width'), '44');
  assert.match(images[1].getAttribute('style'), /width:174px/);
});
test('orphaned CID and local temporary references stop before sending', async () => {
  for (const url of ['cid:missing-logo', 'CID:missing-logo', 'blob:https://mail.example.com/id', 'file:///logo.png']) {
    await assert.rejects(service().toImageUrlHtml({}, `<img src="${url}">`), /Re-upload/);
  }
});
test('stored images are embedded only when metadata and R2 bytes both exist', async () => {
  const rows = [{key: 'attachments/logo.png', filename: 'logo.png', mimeType: 'image/png', size: 3}];
  const api = service({rows});
  for (const src of ['attachments/logo.png']) {
    const result = await api.toImageUrlHtml({}, `<img src="${src}">`);
    assert.equal(result.imageDataList[0].key, 'attachments/logo.png');
    assert.equal(result.imageDataList[0].content.byteLength, 3);
    assert.match(result.html, /src="cid:/);
  }
  await assert.rejects(service().toImageUrlHtml({}, '<img src="attachments/missing.png">'), /unavailable/);
  await assert.rejects(service({rows, object: null}).toImageUrlHtml({}, '<img src="attachments/logo.png">'), /file is missing/);
});
test('external hosts sharing the storage hostname prefix remain external', async () => {
  const src = 'https://images.example.com.other.example/logo.png';
  const result = await service().toImageUrlHtml({}, `<img src="${src}">`);
  assert.equal(result.imageDataList.length, 0);
  assert.equal(parseHTML(result.html).document.querySelector('img').getAttribute('src'), src);
});
test('public R2 images do not require database records or storage bytes', async () => {
  const api = service({object:null});
  api.selectOneByKeys = async (c, keys) => { assert.deepEqual(keys, []); return []; };
  for (const src of ['https://images.example.com/logo1.png', 'https://images.example.com/logo2.svg', 'https://images.example.com/attachments/logo.png?v=2']) {
    const result = await api.toImageUrlHtml({}, `<img src="${src}" width="44">`);
    assert.equal(result.imageDataList.length,0);
    const image = parseHTML(result.html).document.querySelector('img');
    assert.equal(image.getAttribute('src'),src);
    assert.equal(image.getAttribute('width'),'44');
  }
});
