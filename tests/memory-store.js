// Same contract as lib/blob-store.js, kept in memory.
export function memoryStore() {
    const files = new Map();
    const calls = [];
    const note = name => calls.push(name);
    return {
        files,
        calls,
        upload: (pathname, bytes) => files.set(pathname, bytes),
        async signUpload(pathname, options) { note('signUpload'); return `https://upload.test/${pathname}?max=${options.maxBytes}`; },
        async signRead(pathname) { note('signRead'); return `https://read.test/${pathname}`; },
        async putJson(pathname, value) {
            note('putJson');
            if (files.has(pathname)) throw new Error('exists');
            files.set(pathname, JSON.stringify(value));
        },
        async getJson(pathname) { note('getJson'); return files.has(pathname) ? JSON.parse(files.get(pathname)) : null; },
        async info(pathname) { note('info'); return files.has(pathname) ? { size: files.get(pathname).length } : null; },
        async readStart(pathname, length) { note('readStart'); return files.get(pathname).slice(0, length); },
        async list(prefix) { note('list'); return [...files.keys()].filter(path => path.startsWith(prefix)); },
        async remove(pathnames) { note('remove'); pathnames.forEach(path => files.delete(path)); }
    };
}
