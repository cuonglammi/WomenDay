/** @jest-environment jsdom */
import { readFileSync } from 'node:fs';
import { jest } from '@jest/globals';
import { FIELDS } from '../public/fields.js';
import { FileProblem } from '../public/files.js';
import { createMaker } from '../public/maker.js';

const page = readFileSync('public/index.html', 'utf8');
const LINKS = { giftUrl: 'https://gift.test/g/ID', deleteUrl: 'https://gift.test/xoa/ID#KEY' };
const $ = id => document.getElementById(id);
const settle = () => new Promise(resolve => setTimeout(resolve));
let send, prepare, browser, maker;

function open() {
    document.documentElement.innerHTML = page.replace(/<script[\s\S]*?<\/script>/g, '');
    maker = createMaker(document, { send, prepare, browser });
}
beforeEach(() => {
    window.matchMedia = () => ({ matches: false, addEventListener() {} });
    let count = 0;
    URL.createObjectURL = jest.fn(() => `blob:${++count}`);
    URL.revokeObjectURL = jest.fn();
    send = jest.fn(async () => LINKS);
    prepare = jest.fn(async () => new Blob(['jpeg']));
    browser = { clipboard: { writeText: jest.fn(async () => {}) } };
    open();
});
afterEach(() => maker.stop());

const write = (id, value) => { $(id).value = value; $(id).dispatchEvent(new Event('input', { bubbles: true })); };
const submit = async () => { $('create').click(); await settle(); };
async function choose(id, name = 'a.jpg', type = 'image/jpeg', size = 1) {
    const file = new File(['x'], name, { type });
    Object.defineProperty(file, 'size', { value: size });
    Object.defineProperty($(id), 'files', { value: [file], configurable: true });
    $(id).dispatchEvent(new Event('change', { bubbles: true }));
    await settle();
    return file;
}
const errorOf = id => $($(id).getAttribute('aria-describedby').split(' ').at(-1)).textContent;
const leaving = () => {
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
};

test('starts with the design’s wording and an empty message', () => {
    for (const [name, { start }] of Object.entries(FIELDS)) expect($(name).value).toBe(start);
    expect($('captionField').hidden).toBe(true);
    expect($('result').hidden).toBe(true);
});

test('an empty message is pointed out and nothing is sent', async () => {
    await submit();
    expect(errorOf('message')).toBe('Hãy viết lời chúc.');
    expect($('message').getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe($('message'));
    expect(send).not.toHaveBeenCalled();
    write('message', 'Chào');
    expect(errorOf('message')).toBe('');
});

test('too much text says the limit', async () => {
    write('message', 'a'.repeat(1501));
    await submit();
    expect(errorOf('message')).toBe('Tối đa 1.500 ký tự.');
});

test('sends what was entered and shows both links', async () => {
    write('message', 'Chào em');
    await choose('photo');
    const song = await choose('song', 'nhạc.mp3', '');
    await submit();
    expect(send.mock.calls[0][0]).toMatchObject({ fields: { message: 'Chào em', to: 'Gửi em' }, photo: expect.any(Blob), song: { file: song, ext: 'mp3' } });
    expect($('form').hidden).toBe(true);
    expect($('giftUrl').value).toBe(LINKS.giftUrl);
    expect($('deleteUrl').value).toBe(LINKS.deleteUrl);
    expect(document.activeElement).toBe($('giftUrl'));
    expect($('giftUrl').compareDocumentPosition($('deleteUrl')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

test('the caption belongs to the photo, and removed files are let go', async () => {
    await choose('photo');
    expect($('captionField').hidden).toBe(false);
    expect($('photoView').src).toBe('blob:1');
    $('removePhoto').click();
    expect($('captionField').hidden).toBe(true);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:1');
    write('message', 'a');
    await submit();
    expect(send.mock.calls[0][0].photo).toBeNull();
});

test('an over-long caption left behind by a removed photo does not block sending', async () => {
    await choose('photo');
    write('caption', 'a'.repeat(121));
    $('removePhoto').click();
    write('message', 'a');
    await submit();
    expect(send.mock.calls[0][0].fields.caption).toBe('');
});

test.each([['type', 'Chọn ảnh JPEG, PNG hoặc WebP.'], ['size', 'Ảnh tối đa 10 MB.'], ['unreadable', 'Không đọc được ảnh này. Chọn ảnh khác.']])(
    'photo problem: %s', async (code, text) => {
        prepare.mockRejectedValue(new FileProblem(code));
        await choose('photo');
        expect(errorOf('photo')).toBe(text);
        expect($('captionField').hidden).toBe(true);
    });

test('song problems, and removing a song', async () => {
    await choose('song', 'a.wav');
    expect(errorOf('song')).toBe('Chọn tệp MP3 hoặc M4A.');
    await choose('song', 'a.mp3', '', 16 * 1024 * 1024);
    expect(errorOf('song')).toBe('Bài hát tối đa 15 MB.');
    await choose('song', 'a.mp3', '', 0);
    expect(errorOf('song')).toBe('Không đọc được bài hát này. Chọn tệp khác.');
    await choose('song', 'a.mp3');
    expect(errorOf('song')).toBe('');
    expect($('songView').hidden).toBe(false);
    $('removeSong').click();
    expect($('songView').hidden).toBe(true);
});

test.each([['song', 'removeSong', 'a.wav', 'Chọn tệp MP3 hoặc M4A.'], ['photo', 'removePhoto', 'a.gif', 'Chọn ảnh JPEG, PNG hoặc WebP.']])(
    'a refused %s stops the gift, says why, and can be given up', async (id, remove, name, text) => {
        prepare.mockRejectedValue(new FileProblem('type'));
        write('message', 'a');
        await choose(id, name, '');
        await submit();
        expect(send).not.toHaveBeenCalled();
        expect($('status').textContent).toBe(text);
        expect($(remove).hidden).toBe(false);
        $(remove).click();
        expect([errorOf(id), $('status').textContent, $(remove).hidden]).toEqual(['', '', true]);
        await submit();
        expect(send.mock.calls[0][0][id]).toBeNull();
    });

test('a refused second choice keeps the first file, and the gift can be sent', async () => {
    const good = await choose('song', 'good.mp3', '');
    await choose('song', 'bad.wav', '');
    await choose('photo');
    prepare.mockRejectedValue(new FileProblem('type'));
    await choose('photo', 'bad.gif', 'image/gif');
    expect([$('songName').textContent, $('photoView').hidden]).toEqual(['good.mp3', false]);
    write('message', 'a');
    await submit();
    expect(send.mock.calls[0][0]).toMatchObject({ photo: expect.any(Blob), song: { file: good, ext: 'mp3' } });
});

test('creating waits for a photo still being prepared', async () => {
    let finish;
    prepare.mockReturnValue(new Promise(resolve => { finish = resolve; }));
    write('message', 'a');
    await choose('photo');
    await submit();
    expect(send).not.toHaveBeenCalled();
    finish(new Blob(['jpeg']));
    await settle();
    expect(send.mock.calls[0][0].photo).toBeInstanceOf(Blob);
});

test('only the last photo chosen counts', async () => {
    const slow = {};
    prepare.mockImplementationOnce(() => new Promise(resolve => { slow.done = resolve; }));
    await choose('photo', 'first.jpg');
    const second = new Blob(['second']);
    prepare.mockResolvedValueOnce(second);
    await choose('photo', 'second.jpg');
    slow.done(new Blob(['first']));
    await settle();
    write('message', 'a');
    await submit();
    expect(send.mock.calls[0][0].photo).toBe(second);
});

test('tapping create twice makes one gift', async () => {
    let finish;
    send.mockReturnValue(new Promise(resolve => { finish = resolve; }));
    write('message', 'a');
    $('create').click();
    $('create').click();
    $('form').dispatchEvent(new Event('submit', { cancelable: true }));
    await settle();
    expect(send).toHaveBeenCalledTimes(1);
    expect($('fields').disabled).toBe(true);
    finish(LINKS);
    await settle();
    expect($('result').hidden).toBe(false);
});

test('a failure keeps everything and can be retried', async () => {
    send.mockRejectedValueOnce(new Error('lost'));
    write('message', 'Chào em');
    await submit();
    expect($('status').textContent).toBe('Chưa tạo được liên kết. Nội dung của bạn vẫn còn.');
    expect($('create').textContent).toBe('Thử lại');
    expect([$('message').value, $('fields').disabled]).toEqual(['Chào em', false]);
    await submit();
    expect($('result').hidden).toBe(false);
});

test.each([
    [{ code: 'limit' }, 'Hôm nay đã tạo quá nhiều quà từ mạng này. Thử lại vào ngày mai.'],
    [{ code: 'invalid' }, 'Ảnh hoặc bài hát không dùng được. Chọn tệp khác.']
])('server says %j', async (problem, text) => {
    send.mockRejectedValue(Object.assign(new Error(), problem));
    write('message', 'a');
    await submit();
    expect($('status').textContent).toBe(text);
});

test('copy and share', async () => {
    write('message', 'a');
    await submit();
    expect($('share').hidden).toBe(true);
    $('copyGift').click();
    await settle();
    expect(browser.clipboard.writeText).toHaveBeenCalledWith(LINKS.giftUrl);
    expect($('copyGift').textContent).toBe('Đã sao chép');
});

test('a browser that can share gets a share button', async () => {
    browser.share = jest.fn(async () => {});
    open();
    write('message', 'a');
    await submit();
    $('share').click();
    expect(browser.share).toHaveBeenCalledWith({ url: LINKS.giftUrl });
});

test.each([['refuses', { clipboard: { writeText: async () => { throw new Error(); } } }], ['cannot', {}]])(
    'a browser that %s to copy gets the link selected', async (_, limited) => {
        browser = limited;
        open();
        write('message', 'a');
        await submit();
        $('copyDelete').click();
        await settle();
        expect(document.activeElement).toBe($('deleteUrl'));
        expect($('deleteUrl').selectionEnd).toBe(LINKS.deleteUrl.length);
        expect($('copyNote').textContent).toBe('Nhấn giữ để sao chép.');
    });

test('leaving is questioned while sending and until the delete link is copied', async () => {
    let finish;
    send.mockReturnValue(new Promise(resolve => { finish = resolve; }));
    write('message', 'a');
    expect(leaving()).toBe(false);
    await submit();
    expect(leaving()).toBe(true);
    finish(LINKS);
    await settle();
    expect(leaving()).toBe(true);
    $('copyGift').click();
    await settle();
    expect(leaving()).toBe(true);
    $('copyDelete').click();
    await settle();
    expect(leaving()).toBe(false);
});

test('the preview gets the current gift, with a stand-in for an empty message', async () => {
    await choose('photo');
    expect(maker.previewGift()).toEqual({
        to: 'Gửi em', occasion: '20/10', heading: FIELDS.heading.start, message: 'Lời chúc của bạn sẽ hiện ở đây.',
        signature: FIELDS.signature.start, caption: FIELDS.caption.start, photoUrl: 'blob:1', songUrl: null
    });
});
