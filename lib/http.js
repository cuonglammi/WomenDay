import { GiftError } from './gifts.js';

const STATUS = { invalid: 400, incomplete: 409, limit: 429 };
const BODY_MAX = 32 * 1024;

function reply(status, body) {
    const headers = { 'Cache-Control': 'no-store' };
    if (body === undefined) return new Response(null, { status, headers });
    return Response.json(body, { status, headers });
}

async function readBody(request) {
    const text = await request.text();
    if (text.length > BODY_MAX) throw new GiftError('invalid');
    try {
        return JSON.parse(text) ?? {};
    } catch {
        throw new GiftError('invalid');
    }
}

const caller = request => request.headers.get('x-real-ip') || 'unknown';
const giftId = request => new URL(request.url).pathname.split('/').pop();
const missing = () => reply(404, { code: 'missing' });

export function createRoutes(gifts, { log = console.error } = {}) {
    const guard = handle => async request => {
        try {
            return await handle(request);
        } catch (error) {
            if (error instanceof GiftError) return reply(STATUS[error.code], { code: error.code, errors: error.errors });
            // Messages can carry signed addresses, so only the kind of error is logged.
            log('Gift request failed:', error?.name);
            return reply(500, { code: 'error' });
        }
    };

    return {
        startUpload: guard(async request => reply(200, await gifts.start(await readBody(request), caller(request)))),
        createGift: guard(async request => reply(201, await gifts.finish(await readBody(request), caller(request)))),
        readGift: guard(async request => {
            const gift = await gifts.read(giftId(request));
            return gift ? reply(200, gift) : missing();
        }),
        deleteGift: guard(async request => {
            const removed = await gifts.remove(giftId(request), request.headers.get('x-gift-key'));
            return removed ? reply(204) : missing();
        })
    };
}
