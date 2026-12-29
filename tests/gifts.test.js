import { createGifts } from '../lib/gifts.js';
import { PHOTO_MAX, SONG_MAX } from '../public/fields.js';
import { memoryStore } from './memory-store.js';

const bytes = (...start) => Uint8Array.from([...start, ...Array(12).fill(0)].slice(0, 12));
const text = value => new TextEncoder().encode(value.padEnd(12));
const JPEG = bytes(0xff, 0xd8, 0xff, 0xe0);
const MP3 = text('ID3');
const M4A = text('\0\0\0 ftypM4A ');
const HTML = text('<html><body>');
const DAY = 24 * 60 * 60 * 1000;
const IP = '203.0.113.7';
const TEXT = { to: 'Gửi mẹ', occasion: '8/3', heading: 'Chào mẹ', message: 'Con thương mẹ', signature: 'Con', caption: 'Mẹ' };

let store, clock, gifts;
beforeEach(() => {
    store = memoryStore();
    clock = Date.parse('2026-10-19T05:00:00Z');
    gifts = createGifts({ store, limitSecret: 'test', now: () => clock });
});

async function make({ photo = null, song = null, ext = 'mp3', fields = TEXT, ip = IP } = {}) {
    const { id } = await gifts.start({
        ...(photo && { photo: { bytes: photo.length } }),
        ...(song && { song: { bytes: song.length, ext } })
    }, ip);
    if (photo) store.upload(`gifts/${id}/photo.jpg`, photo);
    if (song) store.upload(`gifts/${id}/song.${ext}`, song);
    const made = await gifts.finish({ id, fields, photo: Boolean(photo), song: song ? ext : null }, ip);
    return made;
}

test('a text-only gift reads back without files', async () => {
    const { id } = await make();
    expect(await gifts.read(id)).toEqual({ ...TEXT, caption: '', photoUrl: null, songUrl: null });
});

test('a full gift reads back with its files and caption', async () => {
    const { id } = await make({ photo: JPEG, song: MP3 });
    expect(await gifts.read(id)).toEqual({
        ...TEXT,
        photoUrl: `https://read.test/gifts/${id}/photo.jpg`,
        songUrl: `https://read.test/gifts/${id}/song.mp3`
    });
});

test('start signs an upload address only for the files asked for', async () => {
    const both = await gifts.start({ photo: { bytes: 5 }, song: { bytes: 5, ext: 'm4a' } }, IP);
    expect(both.uploads.photo).toContain(`gifts/${both.id}/photo.jpg?max=${PHOTO_MAX}`);
    expect(both.uploads.song).toContain(`gifts/${both.id}/song.m4a?max=${SONG_MAX}`);
    expect((await gifts.start({}, IP)).uploads).toEqual({});
});

test('ids and keys are random, and the key is never stored', async () => {
    const [a, b] = [await make(), await make()];
    for (const value of [a.id, a.key, b.id, b.key]) expect(value).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(new Set([a.id, a.key, b.id, b.key]).size).toBe(4);
    expect([...store.files].flat().map(String).join()).not.toContain(a.key);
});

test.each([
    ['photo over the limit', { photo: { bytes: PHOTO_MAX + 1 } }],
    ['song over the limit', { song: { bytes: SONG_MAX + 1, ext: 'mp3' } }],
    ['empty photo', { photo: { bytes: 0 } }],
    ['size that is not a number', { photo: { bytes: '5' } }],
    ['unknown song type', { song: { bytes: 5, ext: 'exe' } }]
])('start refuses: %s', async (_, request) => {
    await expect(gifts.start(request, IP)).rejects.toMatchObject({ code: 'invalid' });
});

test('start accepts files exactly at the limit', async () => {
    const { uploads } = await gifts.start({ photo: { bytes: PHOTO_MAX }, song: { bytes: SONG_MAX, ext: 'mp3' } }, IP);
    expect(Object.keys(uploads)).toEqual(['photo', 'song']);
});

test('a promised file that never arrived leaves no gift', async () => {
    const { id } = await gifts.start({ photo: { bytes: 5 } }, IP);
    await expect(gifts.finish({ id, fields: TEXT, photo: true, song: null }, IP)).rejects.toMatchObject({ code: 'incomplete' });
    expect(await gifts.read(id)).toBeNull();
});

test.each([['photo', { photo: HTML }], ['mp3', { song: HTML }], ['m4a', { song: HTML, ext: 'm4a' }]])(
    'a %s that is really a web page is refused and removed', async (_, files) => {
        await expect(make(files)).rejects.toMatchObject({ code: 'invalid' });
        expect(await store.list('gifts/')).toEqual([]);
    });

test('one bad file removes the good one uploaded with it', async () => {
    await expect(make({ photo: HTML, song: MP3 })).rejects.toMatchObject({ code: 'invalid' });
    expect(await store.list('gifts/')).toEqual([]);
});

test('refuses to run without a secret for the daily limit', () => {
    expect(() => createGifts({ store, limitSecret: undefined })).toThrow('LIMIT_SECRET');
});

test('MP3 without a tag, and M4A, are accepted', async () => {
    expect(await make({ song: bytes(0xff, 0xfb, 0x90) })).toHaveProperty('id');
    expect(await make({ song: M4A, ext: 'm4a' })).toHaveProperty('id');
});

test('an empty message is refused with the field named', async () => {
    await expect(make({ fields: { ...TEXT, message: ' ' } })).rejects.toMatchObject({ code: 'invalid', errors: { message: 'required' } });
});

test('an id cannot be finished twice', async () => {
    const { id } = await make();
    await expect(gifts.finish({ id, fields: { message: 'khác' }, photo: false, song: null }, IP)).rejects.toMatchObject({ code: 'invalid' });
    expect((await gifts.read(id)).message).toBe(TEXT.message);
});

test('20 gifts a day per address, by the Vietnam day', async () => {
    for (let i = 0; i < 20; i++) await make();
    await expect(make()).rejects.toMatchObject({ code: 'limit' });
    expect(await make({ ip: '198.51.100.1' })).toHaveProperty('id');
    clock = Date.parse('2026-10-19T17:00:00Z'); // midnight in Vietnam
    expect(await make()).toHaveProperty('id');
});

test('20 is enforced on finishing, not only on starting', async () => {
    const { id } = await gifts.start({}, IP);
    for (let i = 0; i < 20; i++) await make();
    await expect(gifts.finish({ id, fields: TEXT, photo: false, song: null }, IP)).rejects.toMatchObject({ code: 'limit' });
});

test('60 starts a day per address', async () => {
    for (let i = 0; i < 60; i++) await gifts.start({}, IP);
    await expect(gifts.start({}, IP)).rejects.toMatchObject({ code: 'limit' });
});

test('many requests at once cannot slip past the daily limits', async () => {
    const outcomes = await Promise.allSettled(Array.from({ length: 100 }, () => gifts.start({}, IP)));
    const ids = outcomes.filter(one => one.status === 'fulfilled').map(one => one.value.id);
    expect(ids.length).toBeLessThanOrEqual(60);

    const other = '198.51.100.1';
    const started = [];
    for (let i = 0; i < 40; i++) started.push((await gifts.start({}, other)).id);
    await Promise.allSettled(started.map(id => gifts.finish({ id, fields: TEXT, photo: false, song: null }, other)));
    expect((await store.list('gifts/')).length).toBeLessThanOrEqual(20);
});

test('failed attempts do not use up the 20 gifts', async () => {
    for (let i = 0; i < 20; i++) await expect(make({ photo: HTML })).rejects.toMatchObject({ code: 'invalid' });
    expect(await make()).toHaveProperty('id');
});

test('uploads are kept one day until the gift is made, then outlast it', async () => {
    const { id } = await gifts.start({ photo: { bytes: 5 } }, IP);
    expect(store.ttl.get(`gifts/${id}/photo.jpg`)).toBe(1);
    const made = await make({ photo: JPEG, song: MP3 });
    expect(['photo.jpg', 'song.mp3', 'gift.json'].map(name => store.ttl.get(`gifts/${made.id}/${name}`))).toEqual([91, 91, 90]);
});

test('the address itself is never stored', async () => {
    await make();
    expect([...store.files].flat().map(String).join()).not.toContain(IP);
});

test('a gift lasts 90 days', async () => {
    const { id } = await make();
    clock += 89 * DAY;
    expect(await gifts.read(id)).not.toBeNull();
    clock += DAY;
    expect(await gifts.read(id)).toBeNull();
});

test('only the right key deletes, and everything goes', async () => {
    const { id, key } = await make({ photo: JPEG, song: MP3 });
    expect(await gifts.remove(id, (await make()).key)).toBe(false);
    expect(await gifts.remove(id, undefined)).toBe(false);
    expect(await gifts.read(id)).not.toBeNull();
    expect(await gifts.remove(id, key)).toBe(true);
    expect(await store.list(`gifts/${id}/`)).toEqual([]);
    expect(await gifts.read(id)).toBeNull();
});

test.each(['../x', '', 'a'.repeat(23), undefined])('malformed id %p never reaches storage', async id => {
    expect(await gifts.read(id)).toBeNull();
    expect(await gifts.remove(id, 'k')).toBe(false);
    await expect(gifts.finish({ id, fields: TEXT, photo: false, song: null }, IP)).rejects.toMatchObject({ code: 'invalid' });
    expect(store.calls).toEqual([]);
});
