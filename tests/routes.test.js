import { createGifts } from '../lib/gifts.js';
import { createRoutes } from '../lib/http.js';
import { memoryStore } from './memory-store.js';

const SITE = 'https://gift.test';
let store, routes;
beforeEach(() => {
    store = memoryStore();
    routes = createRoutes(createGifts({ store, limitSecret: 'test' }), { log: () => {} });
});

const post = (path, body) => new Request(SITE + path, {
    method: 'POST', headers: { 'x-real-ip': '203.0.113.7' }, body: typeof body === 'string' ? body : JSON.stringify(body)
});
const read = id => routes.readGift(new Request(`${SITE}/api/gifts/${id}`));
const remove = (id, key) => routes.deleteGift(new Request(`${SITE}/api/gifts/${id}`, { method: 'DELETE', headers: key ? { 'X-Gift-Key': key } : {} }));

async function make() {
    const { id } = await (await routes.startUpload(post('/api/uploads', {}))).json();
    const response = await routes.createGift(post('/api/gifts', { id, fields: { message: 'Chào em' }, photo: false, song: null }));
    return { response, ...(await response.clone().json()) };
}

test('make, read, delete', async () => {
    const { response, id, key } = await make();
    expect(response.status).toBe(201);
    const gift = await read(id);
    expect(gift.status).toBe(200);
    expect(await gift.json()).toMatchObject({ message: 'Chào em', photoUrl: null });
    expect((await remove(id, key)).status).toBe(204);
    expect((await read(id)).status).toBe(404);
});

test('starting an upload returns addresses', async () => {
    const response = await routes.startUpload(post('/api/uploads', { photo: { bytes: 5 } }));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ uploads: { photo: expect.stringContaining('photo.jpg') } });
});

test('a wrong key and a missing gift look the same', async () => {
    const { id } = await make();
    const wrong = await remove(id, 'A'.repeat(22));
    const missing = await remove('A'.repeat(22), 'A'.repeat(22));
    expect([wrong.status, missing.status, (await remove(id)).status]).toEqual([404, 404, 404]);
    expect(await wrong.text()).toBe(await missing.text());
    expect((await read(id)).status).toBe(200);
});

test('field problems are named', async () => {
    const response = await routes.createGift(post('/api/gifts', { id: 'A'.repeat(22), fields: {} }));
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ code: 'invalid', errors: { message: 'required' } });
});

test('a missing upload is 409, the daily limit is 429', async () => {
    const { id } = await (await routes.startUpload(post('/api/uploads', { photo: { bytes: 5 } }))).json();
    const incomplete = await routes.createGift(post('/api/gifts', { id, fields: { message: 'a' }, photo: true }));
    expect(incomplete.status).toBe(409);
    for (let i = 0; i < 20; i++) await make();
    expect((await routes.startUpload(post('/api/uploads', {}))).status).toBe(429);
});

test.each([['not JSON', '{'], ['over 32 KB', JSON.stringify({ x: 'a'.repeat(33 * 1024) })], ['null', 'null']])('body that is %s is 400', async (_, body) => {
    expect((await routes.createGift(post('/api/gifts', body))).status).toBe(400);
});

test('storage trouble is a plain 500, logged without detail', async () => {
    const logged = [];
    store.getJson = async () => { throw new Error('secret https://signed.test/x'); };
    routes = createRoutes(createGifts({ store, limitSecret: 'test' }), { log: (...args) => logged.push(args.join(' ')) });
    const response = await read('A'.repeat(22));
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ code: 'error' });
    expect(logged).toHaveLength(1);
    expect(logged[0]).not.toContain('signed.test');
});

test('replies are never cached', async () => {
    const { response, id, key } = await make();
    for (const reply of [response, await read(id), await remove(id, key), await read(id)]) {
        expect(reply.headers.get('Cache-Control')).toBe('no-store');
    }
});
