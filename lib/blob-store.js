import { BlobNotFoundError, del, get, head, issueSignedToken, list, presignUrl, put, setTtl } from '@vercel/blob';

const access = 'private';
const UPLOAD_SECONDS = 60 * 60;

export function blobStore() {
    return {
        async signUpload(pathname, { contentTypes, maxBytes, ttlDays }) {
            const limits = { pathname, allowedContentTypes: contentTypes, maximumSizeInBytes: maxBytes };
            const token = await issueSignedToken({ ...limits, operations: ['put'], validUntil: Date.now() + UPLOAD_SECONDS * 1000 });
            const { presignedUrl } = await presignUrl(token, {
                ...limits, access, operation: 'put', ttlDays, addRandomSuffix: false, allowOverwrite: false
            });
            return presignedUrl;
        },

        async signRead(pathname, seconds) {
            const token = await issueSignedToken({ pathname, operations: ['get'], validUntil: Date.now() + seconds * 1000 });
            return (await presignUrl(token, { access, operation: 'get', pathname })).presignedUrl;
        },

        async putJson(pathname, value, ttlDays) {
            await put(pathname, JSON.stringify(value), { access, ttlDays, addRandomSuffix: false, allowOverwrite: false, contentType: 'application/json' });
        },

        async keep(pathnames, ttlDays) {
            const results = await setTtl(pathnames, { ttlDays });
            if (results.some(result => 'error' in result)) throw new Error('keep failed');
        },

        // Skips the cache, so a deleted gift stops opening at once.
        async getJson(pathname) {
            const found = await get(pathname, { access, useCache: false });
            return found ? new Response(found.stream).json() : null;
        },

        async info(pathname) {
            try {
                return { size: (await head(pathname)).size };
            } catch (error) {
                if (error instanceof BlobNotFoundError) return null;
                throw error;
            }
        },

        async readStart(pathname, length) {
            const { stream } = await get(pathname, { access, useCache: false });
            const reader = stream.getReader();
            const start = [];
            while (start.length < length) {
                const { done, value } = await reader.read();
                if (done) break;
                start.push(...value.subarray(0, length - start.length));
            }
            await reader.cancel();
            return Uint8Array.from(start);
        },

        async list(prefix) {
            const paths = [];
            let cursor;
            do {
                const page = await list({ prefix, cursor });
                paths.push(...page.blobs.map(blob => blob.pathname));
                cursor = page.hasMore ? page.cursor : undefined;
            } while (cursor);
            return paths;
        },

        async remove(pathnames) {
            if (pathnames.length) await del(pathnames);
        }
    };
}
