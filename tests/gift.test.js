/** @jest-environment jsdom */
import { readFileSync } from 'node:fs';
import { jest } from '@jest/globals';
import { createHandkerchief, start } from '../public/gift.js';

const page = readFileSync('public/gift.html', 'utf8');
const GIFT = {
    to: 'Gửi mẹ', occasion: '8/3', heading: 'Chào mẹ', message: 'Dòng một\n\nDòng hai', signature: 'Con', caption: 'Ảnh mẹ',
    photoUrl: 'https://read.test/photo.jpg', songUrl: 'https://read.test/song.mp3'
};
const $ = id => document.getElementById(id);
// jsdom has no Response
const reply = (status, body) => ({ ok: status < 400, status, json: async () => body });
const settle = () => new Promise(resolve => setTimeout(resolve));
let play, pause, cloth;

beforeEach(() => {
    document.documentElement.innerHTML = page.replace(/<script[\s\S]*?<\/script>/g, '');
    window.matchMedia = () => ({ matches: true }); // reduced motion: opens without waiting
    window.scrollTo = () => {};
    play = jest.spyOn(window.HTMLMediaElement.prototype, 'play').mockImplementation(function () {
        this.dispatchEvent(new window.Event('play'));
        return Promise.resolve();
    });
    pause = jest.spyOn(window.HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
    cloth = createHandkerchief(document);
});
afterEach(() => jest.restoreAllMocks());

const open = async () => { $('cover').click(); await settle(); };

test('the cloth cannot be opened before a gift arrives', () => {
    expect($('cover').disabled).toBe(true);
    expect($('hint').textContent).toBe('Đang chuẩn bị khăn…');
});

test('a gift fills every place', () => {
    cloth.setGift(GIFT);
    expect($('cover').disabled).toBe(false);
    expect($('cover').getAttribute('aria-label')).toBe('Gửi mẹ, 8/3. Mở khăn');
    expect($('hint').textContent).toBe('Chạm để mở khăn');
    for (const name of ['to', 'occasion', 'heading', 'message', 'signature', 'caption']) {
        expect(document.querySelector(`[data-field="${name}"]`).textContent).toBe(GIFT[name]);
    }
    expect($('picture').src).toBe(GIFT.photoUrl);
});

test('code typed as a message is shown as text', () => {
    const message = '<img src=x onerror=alert(1)>';
    cloth.setGift({ ...GIFT, message });
    expect(document.querySelector('[data-field="message"]').textContent).toBe(message);
    expect($('letter').querySelector('img')).toBeNull();
});

test('empty optional text leaves no gap, and focus still lands on the letter', async () => {
    cloth.setGift({ ...GIFT, heading: '', signature: '' });
    expect(document.querySelector('[data-field="heading"]').hidden).toBe(true);
    expect(document.querySelector('[data-field="signature"]').hidden).toBe(true);
    await open();
    expect(document.activeElement).toBe($('letter'));
});

test('without a photo there is no way to the photo', () => {
    cloth.setGift({ ...GIFT, photoUrl: null });
    expect($('toPhoto').hidden).toBe(true);
});

test('without a song there is no music button', async () => {
    cloth.setGift({ ...GIFT, songUrl: null });
    await open();
    expect(play).not.toHaveBeenCalled();
    expect($('music').hidden).toBe(true);
});

test('the song starts inside the tap itself', () => {
    cloth.setGift(GIFT);
    expect(play).not.toHaveBeenCalled();
    $('cover').click();
    expect(play).toHaveBeenCalledTimes(1);
    expect($('music').hidden).toBe(false);
});

test('a song that fails does not stop the gift', async () => {
    play.mockImplementation(() => Promise.reject(new Error('no')));
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    cloth.setGift(GIFT);
    await open();
    expect($('cover')).toBeNull();
    expect($('cloth').inert).toBe(false);
    expect($('music').hidden).toBe(true);
});

test('turning the song off while it loads leaves a way to turn it on', async () => {
    let refuse;
    play.mockImplementation(function () {
        this.dispatchEvent(new window.Event('play'));
        return new Promise((_, reject) => { refuse = reject; });
    });
    cloth.setGift(GIFT);
    await open();
    refuse(Object.assign(new Error(), { name: 'AbortError' })); // what pause() does to a pending play()
    await settle();
    expect($('music').hidden).toBe(false);
});

test('an app that blocks sound offers to turn the song on', async () => {
    play.mockRejectedValue(Object.assign(new Error(), { name: 'NotAllowedError' }));
    cloth.setGift(GIFT);
    await open();
    expect([$('music').hidden, $('music').textContent]).toEqual([false, 'Bật nhạc']);
});

test('photo and letter can be visited back and forth', async () => {
    cloth.setGift(GIFT);
    await open();
    $('toPhoto').click();
    expect([$('letter').hidden, $('photo').hidden]).toEqual([true, false]);
    $('toLetter').click();
    expect([$('letter').hidden, $('photo').hidden]).toEqual([false, true]);
});

test('a later edit updates the open cloth without folding it', async () => {
    cloth.setGift(GIFT);
    await open();
    $('toPhoto').click();
    cloth.setGift({ ...GIFT, message: 'Mới', photoUrl: null });
    expect($('cover')).toBeNull();
    expect(document.querySelector('[data-field="message"]').textContent).toBe('Mới');
    expect($('letter').hidden).toBe(false);
    expect(play).toHaveBeenCalledTimes(1);
});

test('replacing the song stops the old one', async () => {
    cloth.setGift(GIFT);
    await open();
    cloth.setGift({ ...GIFT, songUrl: null });
    expect(pause).toHaveBeenCalled();
    expect($('music').hidden).toBe(true);
});

test.each([['a'.repeat(20), '0.4'], ['Gửi em', '1']])('cover name %s has size %s', (to, fit) => {
    cloth.setGift({ ...GIFT, to });
    expect(document.querySelector('.dedication').style.getPropertyValue('--fit')).toBe(fit);
});

test('a missing gift says so, with nothing to retry', () => {
    cloth.showProblem('gone');
    expect($('problem').hidden).toBe(false);
    expect($('problemText').textContent).toBe('Món quà này không còn ở đây.');
    expect($('retry').hidden).toBe(true);
    expect($('cover').hidden).toBe(true);
    expect($('letter').hidden).toBe(true);
});

describe('loading', () => {
    const load = fetch => start({ document, fetch, location: new URL('https://gift.test/g/abc') });

    test('asks for the gift in the address', async () => {
        const fetch = jest.fn(async () => reply(200, GIFT));
        await load(fetch);
        expect(fetch).toHaveBeenCalledWith('/api/gifts/abc');
        expect($('cover').disabled).toBe(false);
    });

    test('404 means gone', async () => {
        await load(async () => reply(404));
        expect($('problemText').textContent).toBe('Món quà này không còn ở đây.');
    });

    test.each([
        ['no connection', async () => { throw new TypeError('offline'); }],
        ['server trouble', async () => reply(500)]
    ])('%s offers a retry that works', async (_, broken) => {
        const fetch = jest.fn(broken);
        await load(fetch);
        expect($('problemText').textContent).toBe('Chưa mở được khăn.');
        fetch.mockImplementation(async () => reply(200, GIFT));
        $('retry').click();
        await settle();
        expect($('problem').hidden).toBe(true);
        expect($('cover').hidden).toBe(false);
        expect($('cover').disabled).toBe(false);
        expect($('letter').hidden).toBe(false);
    });
});

describe('preview', () => {
    const send = (origin, data) => window.dispatchEvent(new window.MessageEvent('message', { origin, data }));

    test('takes gifts only from its own site and fetches nothing', async () => {
        const fetch = jest.fn();
        const parentPost = jest.spyOn(window.parent, 'postMessage').mockImplementation(() => {});
        await start({ document, fetch, location: new URL('https://gift.test/gift.html?preview') });
        expect(parentPost).toHaveBeenCalledWith({ type: 'preview-ready' }, 'https://gift.test');
        send('https://evil.test', { type: 'gift', gift: GIFT });
        expect($('cover').disabled).toBe(true);
        send('https://gift.test', { type: 'gift', gift: GIFT });
        expect($('cover').disabled).toBe(false);
        expect(fetch).not.toHaveBeenCalled();
    });
});

test('the page carries nobody’s personal text or photo', () => {
    expect(page).not.toMatch(/Gửi đến người phụ nữ|flower\.png|Với tất cả tình yêu/);
});
