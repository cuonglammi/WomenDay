import { sendGift } from '../public/send.js';

const ORIGIN = 'https://gift.test';
const fields = { message: 'Chào em' };
const photo = { size: 100 };
const song = { file: new File(['a'.repeat(300)], 'a.m4a', { type: 'video/mp4' }), ext: 'm4a' };
const reply = (status, body) => ({ ok: status < 400, status, json: async () => body });

function server({ finish = reply(201, { id: 'ID', key: 'KEY' }), begin, put } = {}) {
    const calls = [];
    return {
        calls,
        origin: ORIGIN,
        fetch: async (url, options) => {
            calls.push([url, JSON.parse(options.body)]);
            if (url === '/api/gifts') return finish;
            return begin ?? reply(200, { id: 'ID', uploads: { photo: 'photo-url', song: 'song-url' } });
        },
        put: put ?? (async (url, blob, onProgress) => { calls.push([url, blob]); onProgress(0.5); onProgress(1); })
    };
}

test('uploads first, then makes the gift, then gives both links', async () => {
    const site = server();
    expect(await sendGift({ fields, photo, song }, site)).toEqual({ giftUrl: `${ORIGIN}/g/ID`, deleteUrl: `${ORIGIN}/xoa/ID#KEY` });
    expect(site.calls).toEqual([
        ['/api/uploads', { photo: { bytes: 100 }, song: { bytes: 300, ext: 'm4a' } }],
        ['photo-url', photo],
        ['song-url', expect.any(Blob)],
        ['/api/gifts', { id: 'ID', fields, photo: true, song: 'm4a' }]
    ]);
});

test.each([['mp3', '', 'audio/mpeg'], ['mp3', 'application/octet-stream', 'audio/mpeg'], ['m4a', 'video/mp4', 'audio/mp4']])(
    'a .%s the phone calls "%s" is uploaded as %s', async (ext, type, expected) => {
        const site = server();
        await sendGift({ fields, photo: null, song: { file: new File(['nhạc'], `a.${ext}`, { type }), ext } }, site);
        const [, sent] = site.calls.find(([url]) => url === 'song-url');
        expect([sent.type, await sent.text()]).toEqual([expected, 'nhạc']);
    });

test('text alone uploads nothing', async () => {
    const site = server();
    await sendGift({ fields, photo: null, song: null }, site);
    expect(site.calls).toEqual([['/api/uploads', {}], ['/api/gifts', { id: 'ID', fields, photo: false, song: null }]]);
});

test('a failed upload never makes a gift', async () => {
    const site = server({ put: async () => { throw new Error('lost'); } });
    await expect(sendGift({ fields, photo, song: null }, site)).rejects.toThrow('lost');
    expect(site.calls.map(([url]) => url)).toEqual(['/api/uploads']);
});

test('the daily limit and field problems are passed on', async () => {
    await expect(sendGift({ fields }, server({ begin: reply(429, { code: 'limit' }) }))).rejects.toMatchObject({ code: 'limit' });
    await expect(sendGift({ fields }, server({ finish: reply(400, { code: 'invalid', errors: { message: 'required' } }) })))
        .rejects.toMatchObject({ code: 'invalid', errors: { message: 'required' } });
});

test('a server page that is not JSON is still a plain failure', async () => {
    const broken = { ok: false, status: 502, json: async () => { throw new SyntaxError(); } };
    await expect(sendGift({ fields }, server({ begin: broken }))).rejects.toMatchObject({ code: 'error' });
});

test('progress is weighted by size and only goes up', async () => {
    const seen = [];
    await sendGift({ fields, photo, song }, { ...server(), onProgress: value => seen.push(value) });
    expect(seen).toEqual([0.125, 0.25, 0.625, 1]);
});
