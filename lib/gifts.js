import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { PHOTO_MAX, SONG_MAX, cleanFields } from '../public/fields.js';

const DAY = 24 * 60 * 60 * 1000;
const VIETNAM = 7 * 60 * 60 * 1000;
const LIFE_DAYS = 90;
const GIFTS_PER_DAY = 20;
// An abandoned upload still costs storage, so unfinished attempts are capped too.
const STARTS_PER_DAY = 60;
const UNFINISHED_DAYS = 1;
const READ_SECONDS = 6 * 60 * 60;

const KINDS = {
    photo: { name: 'photo.jpg', max: PHOTO_MAX, types: ['image/jpeg'], starts: b => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
    mp3: {
        name: 'song.mp3', max: SONG_MAX, types: ['audio/mpeg'],
        starts: b => String.fromCharCode(...b.slice(0, 3)) === 'ID3' || (b[0] === 0xff && b[1] >> 5 === 7)
    },
    m4a: { name: 'song.m4a', max: SONG_MAX, types: ['audio/mp4', 'audio/x-m4a'], starts: b => String.fromCharCode(...b.slice(4, 8)) === 'ftyp' }
};
const songKind = ext => (ext === 'mp3' || ext === 'm4a' ? KINDS[ext] : null);

export class GiftError extends Error {
    constructor(code, errors) {
        super(code);
        this.code = code;
        this.errors = errors;
    }
}

const randomId = () => randomBytes(16).toString('base64url');
const isId = value => typeof value === 'string' && /^[A-Za-z0-9_-]{22}$/.test(value);
const hash = value => createHash('sha256').update(value).digest('hex');

export function createGifts({ store, limitSecret, now = Date.now }) {
    if (!limitSecret) throw new Error('LIMIT_SECRET is not set');
    const pathOf = (id, name) => `gifts/${id}/${name}`;

    // Marks first and counts after, so requests sent together cannot all slip past the limit.
    async function takeTurn(kind, ip) {
        const day = new Date(now() + VIETNAM).toISOString().slice(0, 10);
        const folder = `limits/${day}/${createHmac('sha256', limitSecret).update(ip).digest('hex')}/`;
        await store.putJson(`${folder}${kind}-${randomId()}`, {}, 1);
        const marks = await store.list(folder);
        const count = name => marks.filter(path => path.startsWith(`${folder}${name}-`)).length;
        const full = kind === 'gift'
            ? count('gift') > GIFTS_PER_DAY
            : count('gift') >= GIFTS_PER_DAY || count('start') > STARTS_PER_DAY;
        if (full) throw new GiftError('limit');
    }

    async function start(request, ip) {
        const wanted = {};
        if (request?.photo) wanted.photo = [KINDS.photo, request.photo.bytes];
        if (request?.song) wanted.song = [songKind(request.song.ext), request.song.bytes];
        for (const [kind, size] of Object.values(wanted)) {
            if (!kind || !Number.isInteger(size) || size < 1 || size > kind.max) throw new GiftError('invalid');
        }

        await takeTurn('start', ip);

        const id = randomId();
        const uploads = {};
        for (const [name, [kind]] of Object.entries(wanted)) {
            uploads[name] = await store.signUpload(pathOf(id, kind.name), { contentTypes: kind.types, maxBytes: kind.max, ttlDays: UNFINISHED_DAYS });
        }
        return { id, uploads };
    }

    async function checkFile(id, kind) {
        const path = pathOf(id, kind.name);
        const info = await store.info(path);
        if (!info) throw new GiftError('incomplete');
        if (info.size > kind.max || !kind.starts(await store.readStart(path, 12))) {
            await store.remove(await store.list(`gifts/${id}/`));
            throw new GiftError('invalid');
        }
    }

    async function finish({ id, fields: input, photo, song }, ip) {
        const { fields, errors } = cleanFields(input);
        if (Object.keys(errors).length) throw new GiftError('invalid', errors);
        if (!isId(id) || (song && !songKind(song))) throw new GiftError('invalid');

        // A finished gift's files must not be touched by a second attempt.
        if (await store.getJson(pathOf(id, 'gift.json'))) throw new GiftError('invalid');
        const files = [photo && KINDS.photo, song && songKind(song)].filter(Boolean);
        for (const kind of files) await checkFile(id, kind);
        await takeTurn('gift', ip);
        // One day longer than the record, so a file never disappears before its gift.
        if (files.length) await store.keep(files.map(kind => pathOf(id, kind.name)), LIFE_DAYS + 1);

        const key = randomId();
        await store.putJson(pathOf(id, 'gift.json'), {
            ...fields,
            caption: photo ? fields.caption : '',
            photo: Boolean(photo),
            song: song || null,
            keyHash: hash(key),
            createdAt: now()
        }, LIFE_DAYS);
        return { id, key };
    }

    async function load(id) {
        if (!isId(id)) return null;
        const record = await store.getJson(pathOf(id, 'gift.json'));
        return record && now() - record.createdAt < LIFE_DAYS * DAY ? record : null;
    }

    async function read(id) {
        const record = await load(id);
        if (!record) return null;
        const { photo, song, keyHash, createdAt, ...fields } = record;
        const [photoUrl, songUrl] = await Promise.all([
            photo ? store.signRead(pathOf(id, KINDS.photo.name), READ_SECONDS) : null,
            song ? store.signRead(pathOf(id, KINDS[song].name), READ_SECONDS) : null
        ]);
        return { ...fields, photoUrl, songUrl };
    }

    async function remove(id, key) {
        const record = await load(id);
        if (!record || typeof key !== 'string') return false;
        if (!timingSafeEqual(Buffer.from(hash(key)), Buffer.from(record.keyHash))) return false;
        await store.remove(await store.list(`gifts/${id}/`));
        return true;
    }

    return { start, finish, read, remove };
}
