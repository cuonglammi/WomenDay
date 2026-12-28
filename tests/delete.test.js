/** @jest-environment jsdom */
import { readFileSync } from 'node:fs';
import { jest } from '@jest/globals';
import { startDelete } from '../public/delete.js';

const page = readFileSync('public/delete.html', 'utf8').replace(/<script[\s\S]*?<\/script>/g, '');
const $ = id => document.getElementById(id);
const settle = () => new Promise(resolve => setTimeout(resolve));
const KEY = 'abcdefghijklmnopqrstuv';
const PARTIAL = 'Liên kết xóa chưa đầy đủ. Hãy sao chép lại toàn bộ liên kết.';
let fetch;

function open(hash = `#${KEY}`) {
    document.documentElement.innerHTML = page;
    startDelete({ document, location: { pathname: '/xoa/ID', hash }, fetch });
}
const press = async () => { $('remove').click(); await settle(); };

beforeEach(() => { fetch = jest.fn(async () => ({ ok: true, status: 204 })); });

test('opening the page only asks', async () => {
    open();
    await settle();
    expect($('title').textContent).toBe('Xóa món quà này?');
    expect($('remove').textContent).toBe('Xóa quà');
    expect(fetch).not.toHaveBeenCalled();
});

test('tapping twice sends one request, with the key in a header', async () => {
    open();
    $('remove').click();
    $('remove').click();
    await settle();
    expect(fetch.mock.calls).toEqual([['/api/gifts/ID', { method: 'DELETE', headers: { 'X-Gift-Key': KEY } }]]);
    expect($('title').textContent).toBe('Đã xóa quà. Liên kết không còn mở được.');
    expect($('remove').hidden).toBe(true);
    expect(document.activeElement).toBe($('title'));
});

test('a gift that is not found is never called deleted', async () => {
    fetch.mockResolvedValue({ ok: false, status: 404 });
    open();
    await press();
    expect($('title').textContent).toBe('Không tìm thấy quà. Nếu quà vẫn mở được, hãy sao chép lại toàn bộ liên kết xóa.');
    expect($('remove').hidden).toBe(true);
});

test.each([
    ['no connection', () => fetch.mockRejectedValueOnce(new TypeError())],
    ['a server failure', () => fetch.mockResolvedValueOnce({ ok: false, status: 500 })]
])('%s can be retried', async (_, fail) => {
    fail();
    open();
    await press();
    expect($('note').textContent).toBe('Chưa xóa được. Quà vẫn còn.');
    expect([$('remove').textContent, $('remove').disabled]).toEqual(['Thử lại', false]);
    await press();
    expect($('title').textContent).toBe('Đã xóa quà. Liên kết không còn mở được.');
    expect($('note').textContent).toBe('');
});

test.each(['', '#', `#${KEY.slice(0, 21)}`, `#${KEY}.`])('a link with a damaged key (%j) offers no button', hash => {
    open(hash);
    expect($('title').textContent).toBe(PARTIAL);
    expect($('remove').hidden).toBe(true);
});
