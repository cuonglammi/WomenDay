# Gift Maker Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let anyone make a handkerchief gift with their own message, photo and song, and send it as a private link.

**Architecture:** Static pages in `public/` and small Vercel functions in `api/`. All gift rules live in `lib/gifts.js`, which talks to storage through a small `store` object, so tests use an in-memory store. Browsers upload files straight to a private Vercel Blob store with signed addresses. The sender's preview is the real receiver page in an iframe.

**Tech Stack:** Plain HTML/CSS/ES modules, Vercel Functions (web handlers), `@vercel/blob` ^3.0.1, Jest 30, `jest-environment-jsdom` 30.

**Spec:** `docs/superpowers/specs/2026-12-28-gift-maker-design.md`

## Global Constraints

- No framework and no browser build step. Node >=22 (required by `@vercel/blob` 3).
- `package.json` has `"type": "module"`. Tests run with `node --experimental-vm-modules node_modules/jest/bin/jest.js`.
- All page text is Vietnamese. Keep the colours, fonts and motion rules now in `style.css`.
- Limits: to 20, occasion 12, heading 80, message 1,500 (required), signature 80, caption 120 characters; photo 10 MB; song 15 MB, MP3 or M4A. MB = 1024 x 1024 bytes.
- Gifts last 90 days. At most 20 finished gifts per connection per day.
- Gift ids and delete keys: 16 random bytes, base64url (22 characters). Store only the SHA-256 of the delete key.
- User text reaches the page only through `textContent`.
- Never log message text, delete keys, IP addresses or signed addresses.
- Only `public/` is served. Leave `.idea/material_theme_project_new.xml` and unused `image/` files alone.
- Commit messages end with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.
- Do not push, merge or deploy to production without the owner's yes.

## Review Focus

1. Vietnamese text pasted in decomposed form (letter + separate accent): counted and stored as normal letters, not rejected early. (Task 2)
2. Create button tapped twice on a slow phone: one gift, one pair of links. (Task 7)
3. A 20-character name on the cover of a 320 px phone: shrinks to fit the top fold. (Task 5)
4. A phone giving a song an empty or unusual file type: accepted by its `.mp3`/`.m4a` name, then checked by content. (Tasks 3, 6)
5. Zalo/Messenger's built-in browser lacking copy or share: the link is shown selected, ready to copy by hand. (Task 7)

## Files

| File | Responsibility |
|---|---|
| `public/fields.js` | Field limits, defaults, validation; used by browser and server |
| `lib/gifts.js` | Start, finish, read and remove a gift; daily limits |
| `lib/blob-store.js` | The `store` object backed by `@vercel/blob` |
| `lib/http.js` | JSON replies, error mapping, caller address |
| `api/uploads.js`, `api/gifts.js`, `api/gifts/[id].js` | Thin routes |
| `public/gift.html`, `gift.css`, `gift.js`, `embroidery.js` | Receiver page, moved from today's three files |
| `public/index.html`, `maker.css`, `maker.js`, `files.js`, `send.js` | Sender page, file preparation, upload flow |
| `public/delete.html`, `delete.js` | Delete page |
| `vercel.json` | Output folder, addresses, headers |
| `tests/memory-store.js`, `tests/*.test.js` | In-memory store and tests |

---

### Task 1: Prove storage works from a browser

**Files:**
- Modify: `package.json`, `package-lock.json`
- Create (throwaway): `spike/`

**Owner needed:** sign in with `npx vercel login`, choose the existing project in `npx vercel link`, and approve creating the store and the preview deployment.

- [ ] **Step 1: Save the finished redesign on a branch**

```bash
git switch -c gift-maker
git add script.js style.css test.html && git commit -m "Redesign gift as an embroidered handkerchief"
git add docs && git commit -m "Add gift maker design and plan"
```

- [ ] **Step 2: Set up packages**

`npm install @vercel/blob@^3.0.1` and `npm install -D jest-environment-jsdom@^30`. Set `"type": "module"`, `"engines": {"node": ">=22"}`, remove `"main"`, and set `test` to `node --experimental-vm-modules node_modules/jest/bin/jest.js --passWithNoTests`. Add `.vercel` and `.env*` to `.gitignore`.
Run: `npm test`. Expected: exit 0, "No tests found".

- [ ] **Step 3: Create the store (ask the owner first)**

Run: `npx vercel blob create-store womenday-gifts --access private --yes`. Expected: store created and connected.

- [ ] **Step 4: Deploy a spike as a preview, never production**

One page and one function: the function calls `issueSignedToken` then `presignUrl` for a `put` (`access: 'private'`, `maximumSizeInBytes`, `ttlDays: 1`) and a `get`; the page PUTs a chosen file, then shows it in `<img>` or `<audio controls>`.

- [ ] **Step 5: Check and record results under "Storage findings" at the end of this plan**

| Check | Pass |
|---|---|
| PUT from the preview site to the signed address | 200, no CORS error |
| File 1 byte over `maximumSizeInBytes` | rejected |
| Second PUT to the same address with `allowOverwrite: false` | rejected |
| `head()` on the file | has `size` and an `expiresAt` 1 to 2 days ahead |
| Song from the signed `get` address on a real iPhone | plays, and seeking works |

If a check fails, stop and bring it to the owner: the design depends on it.

- [ ] **Step 6: Delete `spike/` and commit**

```bash
git add package.json package-lock.json .gitignore docs && git commit -m "Set up storage for gifts"
```

---

### Task 2: Field rules shared by page and server

**Files:** Create `public/fields.js`; Test `tests/fields.test.js`

**Interfaces — Produces:**
- `FIELDS: Record<'to'|'occasion'|'heading'|'message'|'signature'|'caption', {max: number, start: string}>`
- `PHOTO_MAX`, `SONG_MAX`: bytes
- `cleanFields(input: unknown): {fields: Record<string,string>, errors: Record<string,'required'|'too-long'>}`
- `countCharacters(text: string): number`

- [ ] **Step 1: Write the failing tests**

```js
import { FIELDS, cleanFields, countCharacters } from '../public/fields.js';

test('starting values match the design', () => {
    expect(FIELDS.to).toEqual({ max: 20, start: 'Gửi em' });
    expect(FIELDS.occasion).toEqual({ max: 12, start: '20/10' });
    expect(FIELDS.heading).toEqual({ max: 80, start: 'Chúc mừng Ngày Phụ nữ Việt Nam!' });
    expect(FIELDS.message).toEqual({ max: 1500, start: '' });
    expect(FIELDS.signature).toEqual({ max: 80, start: 'Với tất cả tình yêu thương ❤️' });
    expect(FIELDS.caption).toEqual({ max: 120, start: 'Món quà đặc biệt dành tặng người phụ nữ tuyệt vời nhất! 🌹' });
});
test('message is required, spaces do not count', () => {
    expect(cleanFields({ message: '  \n ' }).errors).toEqual({ message: 'required' });
});
test('limit is inclusive', () => {
    expect(cleanFields({ message: 'a'.repeat(1500) }).errors).toEqual({});
    expect(cleanFields({ message: 'a'.repeat(1501) }).errors).toEqual({ message: 'too-long' });
});
test('decomposed Vietnamese is counted and stored composed', () => {
    const { fields, errors } = cleanFields({ message: 'ế'.repeat(1500).normalize('NFD') });
    expect(errors).toEqual({});
    expect(fields.message).toBe('ế'.repeat(1500));
});
test('an emoji outside the basic range counts once', () => expect(countCharacters('💕')).toBe(1));
test('line breaks are kept, as \\n', () => {
    expect(cleanFields({ message: 'a\r\n\r\nb' }).fields.message).toBe('a\n\nb');
});
test('unknown and non-text input', () => {
    const { fields } = cleanFields({ message: 'a', to: 5, admin: 'x' });
    expect(fields.to).toBe('');
    expect(fields).not.toHaveProperty('admin');
    expect(cleanFields(null).errors).toEqual({ message: 'required' });
});
```

- [ ] **Step 2:** Run `npm test -- fields`. Expected: FAIL, cannot find `fields.js`.
- [ ] **Step 3:** Implement. Trim, normalise to NFC, count code points. Every known key is always present in `fields`; empty optional fields stay empty.
- [ ] **Step 4:** Run `npm test -- fields`. Expected: PASS.
- [ ] **Step 5:** Drop `--passWithNoTests` from `package.json` now that tests exist. Commit: `git add public/fields.js tests/fields.test.js package.json && git commit -m "Add gift field rules"`

---

### Task 3: Gift rules

**Files:** Create `lib/gifts.js`, `tests/memory-store.js`; Test `tests/gifts.test.js`

**Interfaces**
- Consumes: Task 2.
- Produces the `store` contract (all async):
  - `signUpload(pathname, {contentTypes: string[], maxBytes, ttlDays}): string`
  - `signRead(pathname, seconds): string`
  - `putJson(pathname, value, ttlDays): void`, throws if the path exists
  - `getJson(pathname): object|null`
  - `info(pathname): {size: number}|null`
  - `readStart(pathname, length): Uint8Array`
  - `list(prefix): string[]`
  - `remove(pathnames: string[]): void`, missing files are fine
- Produces `createGifts({store, limitSecret: string, now = Date.now})` returning:
  - `start({photo?: {bytes}, song?: {bytes, ext: 'mp3'|'m4a'}}, ip): {id, uploads: {photo?: string, song?: string}}`
  - `finish({id, fields, photo: boolean, song: 'mp3'|'m4a'|null}, ip): {id, key}`
  - `read(id): {to, occasion, heading, message, signature, caption, photoUrl: string|null, songUrl: string|null} | null`
  - `remove(id, key): boolean`
- Produces `class GiftError extends Error {code: 'invalid'|'limit'|'incomplete'; errors?: object}`
- `tests/memory-store.js` exports `memoryStore()` with this contract plus `files: Map` and `upload(pathname, Uint8Array)`.

**Decisions**
- Paths: `gifts/<id>/photo.jpg`, `gifts/<id>/song.<ext>`, `gifts/<id>/gift.json`, `limits/<YYYY-MM-DD>/<hash>/start-<random>` and `.../gift-<random>`.
- Files get `ttlDays` 91 and the record 90, so a photo never disappears before its gift. Limit markers get 1.
- `read` also treats a record 90 or more days old as gone.
- Day is Vietnam time (UTC+7). `hash` is HMAC-SHA-256 of the address with `limitSecret`.
- Limits: 20 `gift-` markers. Also 60 `start-` markers, because an abandoned upload still costs storage; both give code `limit`.
- `finish` checks size with `info` and content with `readStart(…, 12)`: JPEG starts `FF D8 FF`; MP3 starts `ID3` or `FF` followed by a byte whose top three bits are set; M4A has `ftyp` at byte 4. A missing file is `incomplete`; a wrong one is `invalid`, and its files are removed.
- `photo` false: caption is stored empty. Read addresses last 6 hours so a looping song keeps working.
- Compare key hashes with `crypto.timingSafeEqual`.

- [ ] **Step 1: Write `memoryStore()` and the failing tests**

Shared setup: `JPEG`, `MP3`, `M4A` are 12-byte arrays with the right starts; `make(overrides)` runs `start`, uploads and `finish`.

| Test | Assertion |
|---|---|
| text-only gift round trip | `read(id)` equals the cleaned fields with `photoUrl: null, songUrl: null` |
| full gift | both addresses are strings; caption kept |
| no photo | caption reads back `''` |
| ids | `id` and `key` match `/^[A-Za-z0-9_-]{22}$/`; two gifts differ |
| key is not stored | no value in `store.files` contains `key` |
| over-size declared photo or song (limit + 1) | `start` rejects `{code: 'invalid'}`; exactly the limit is accepted |
| ext `'exe'` | `start` rejects `{code: 'invalid'}` |
| photo promised, never uploaded | `finish` rejects `{code: 'incomplete'}`; `read(id)` is null |
| HTML bytes uploaded as photo or song | `finish` rejects `{code: 'invalid'}`; files removed |
| MP3 starting `FF FB` | accepted |
| empty message | rejects with `errors: {message: 'required'}` |
| finishing the same id twice | second rejects; first gift unchanged |
| 21st finished gift, same address | rejects `{code: 'limit'}`; another address succeeds; the next Vietnam day succeeds |
| 61st start | rejects `{code: 'limit'}` |
| address privacy | no path contains the raw IP |
| 89 days later / 90 days later | gift / null |
| `remove` with wrong key | `false`; gift still reads |
| `remove` with right key | `true`; no path under `gifts/<id>/` remains; `read` null |
| malformed ids (`'../x'`, `''`, 23 characters) | `read` null, `remove` false, store never called |

- [ ] **Step 2:** Run `npm test -- gifts`. Expected: FAIL, cannot find `lib/gifts.js`.
- [ ] **Step 3:** Implement `lib/gifts.js`.
- [ ] **Step 4:** Run `npm test -- gifts`. Expected: PASS.
- [ ] **Step 5:** `git add lib tests && git commit -m "Add gift creation, reading and deletion rules"`

---

### Task 4: Storage adapter and routes

**Files:** Create `lib/blob-store.js`, `lib/http.js`, `api/uploads.js`, `api/gifts.js`, `api/gifts/[id].js`, `vercel.json`; Test `tests/routes.test.js`

**Interfaces**
- Consumes: Task 3.
- Produces `blobStore()` meeting the store contract; `createRoutes(gifts)` in `lib/http.js` returning `{startUpload, createGift, readGift, deleteGift}`, each `(Request) => Promise<Response>`.

| Request | Success | Failure |
|---|---|---|
| `POST /api/uploads` `{photo?, song?}` | 200 `{id, uploads}` | 400, 429 |
| `POST /api/gifts` `{id, fields, photo, song}` | 201 `{id, key}` | 400 `{code, errors}`, 409 incomplete, 429 |
| `GET /api/gifts/<id>` | 200 gift | 404 |
| `DELETE /api/gifts/<id>`, header `X-Gift-Key` | 204 | 404 for a wrong key or missing gift alike |

- [ ] **Step 1: Write failing route tests** using `createRoutes(createGifts({store: memoryStore(), limitSecret: 'test'}))`: every row above; a body that is not JSON gives 400; a body over 32 KB gives 400; every reply has `Cache-Control: no-store`; an unexpected store error gives 500 `{code: 'error'}` with no detail.
- [ ] **Step 2:** Run `npm test -- routes`. Expected: FAIL.
- [ ] **Step 3: Implement the routes.** Caller address comes from `x-real-ip`, else `'unknown'`. API files only wire `createRoutes` to exported `GET`/`POST`/`DELETE`. `LIMIT_SECRET` missing must throw, not fall back.
- [ ] **Step 4: Implement `blobStore()`** with `issueSignedToken`, `presignUrl`, `put`, `get`, `head`, `list`, `del`, always `access: 'private'` and `allowOverwrite: false`. `getJson` passes `useCache: false` so deleted gifts vanish at once. `list` follows pages. Song content types: `audio/mpeg`, `audio/mp4`, `audio/x-m4a`. Upload addresses last 1 hour.
- [ ] **Step 5: Write `vercel.json`**

```json
{
    "$schema": "https://openapi.vercel.sh/vercel.json",
    "framework": null,
    "outputDirectory": "public",
    "rewrites": [
        { "source": "/g/:id", "destination": "/gift.html" },
        { "source": "/xoa/:id", "destination": "/delete.html" }
    ],
    "redirects": [{ "source": "/test.html", "destination": "/", "permanent": false }],
    "headers": [
        { "source": "/(g|xoa)/(.*)", "headers": [
            { "key": "X-Robots-Tag", "value": "noindex, nofollow" },
            { "key": "Referrer-Policy", "value": "no-referrer" }
        ] },
        { "source": "/(.*)", "headers": [{ "key": "X-Content-Type-Options", "value": "nosniff" }] }
    ]
}
```

- [ ] **Step 6:** Run `npm test`. Expected: PASS.
- [ ] **Step 7:** Owner adds `LIMIT_SECRET` (32+ random characters) in Vercel for preview and production. Deploy a preview and check with `curl`: create a text gift, read it (200), delete it (204), read again (404).
- [ ] **Step 8:** `git add api lib tests vercel.json && git commit -m "Add gift storage and routes"`

---

### Task 5: Receiver page shows any gift

**Files:**
- Move: `test.html` to `public/gift.html`, `style.css` to `public/gift.css`, `script.js` to `public/gift.js` (with `git mv`)
- Create: `public/embroidery.js` (the `petal`, `leaf`, `MOTIFS`, `embroider` code, unchanged)
- Test: `tests/gift.test.js` (jsdom)

**Interfaces**
- Consumes: `GET /api/gifts/<id>`.
- Produces `createHandkerchief(document): {setGift(gift), showProblem('gone'|'offline', retry?)}`, with `gift` shaped as in Task 3's `read`.
- Preview: at `/gift.html?preview` the page fetches nothing. It posts `{type: 'preview-ready'}` to its parent and accepts `{type: 'gift', gift}` only when `event.origin === location.origin`.

- [ ] **Step 1: Write failing tests** that load `public/gift.html` into jsdom:

| Test | Assertion |
|---|---|
| before a gift arrives | `#cover` is disabled; hint reads "Đang chuẩn bị khăn…" |
| after `setGift` | cover enabled; hint "Chạm để mở khăn"; all text in place |
| message `<img src=x onerror=alert(1)>` | shown literally; no `img` inside `#letter` |
| `photoUrl: null` | `#toPhoto` hidden |
| `songUrl: null` | `#music` stays hidden after opening |
| song `play()` rejects | letter still opens |
| second `setGift` after opening | text updates; the cloth does not refold |
| `showProblem('gone')` | "Món quà này không còn ở đây."; no retry button |
| `showProblem('offline', retry)` | "Chưa mở được khăn" and "Thử lại" calls `retry` |
| fetch gives 404 / rejects / 500 | `gone` / `offline` / `offline` |
| 20-character `to` | `.dedication` has `--fit: 0.4` (`min(1, 8 / longest line)`) |

- [ ] **Step 2:** Run `npm test -- gift.test`. Expected: FAIL.
- [ ] **Step 3: Implement.** Remove the personal text and `flower.png` from the markup. Keep title and Open Graph text general. Message uses `white-space: pre-line`; long words wrap. Multiply the cover font size by `--fit`. Preload the song once the gift arrives, and call `play()` directly inside the tap. Empty heading, signature or caption hides its element, and focus then goes to the section. Replace the `noscript` rules with "Hãy bật JavaScript để mở khăn."
- [ ] **Step 4: Photo of any shape.** Frame shrinks to the photo; photo is at most 76vw wide and 64svh high (portrait phone), 45vw and 78svh (wide screens), never enlarged past its own size.
- [ ] **Step 5:** Run `npm test`. Expected: PASS.
- [ ] **Step 6: Look at it** in preview mode at 320x568, 375x812, 667x375 and 1280x800 with: a 20-character name, a 1,500-character message, a landscape photo, no photo, reduced motion. Expected: nothing overlaps, no sideways scrolling, the letter scrolls.
- [ ] **Step 7:** `git add -A public tests script.js style.css test.html && git commit -m "Show any gift on the handkerchief page"`

---

### Task 6: Prepare photos and songs in the browser

**Files:** Create `public/files.js`; Test `tests/files.test.js` (jsdom)

**Interfaces — Produces:**
- `fitWithin(width, height, max = 2000): {width, height}`
- `preparePhoto(file: File): Promise<Blob>`, a JPEG
- `checkSong(file: File): {ext: 'mp3'|'m4a'}`
- `class FileProblem extends Error {code: 'type'|'size'|'unreadable'}`

- [ ] **Step 1: Write the failing tests**

```js
expect(fitWithin(4000, 3000)).toEqual({ width: 2000, height: 1500 });
expect(fitWithin(1179, 2062)).toEqual({ width: 1144, height: 2000 });
expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
expect(fitWithin(9000, 2)).toEqual({ width: 2000, height: 1 });
expect(checkSong(new File(['x'], 'Bài hát.MP3', { type: '' }))).toEqual({ ext: 'mp3' });
expect(checkSong(new File(['x'], 'a.m4a', { type: 'audio/x-m4a' }))).toEqual({ ext: 'm4a' });
expect(() => checkSong(new File(['x'], 'a.wav'))).toThrow(expect.objectContaining({ code: 'type' }));
```

Also: song of `SONG_MAX + 1` bytes and photo of `PHOTO_MAX + 1` bytes give `size`; an empty song gives `unreadable`; a GIF photo gives `type`; a photo whose `createImageBitmap` rejects gives `unreadable`.

- [ ] **Step 2:** Run `npm test -- files`. Expected: FAIL.
- [ ] **Step 3: Implement.** Always redraw the photo, even a small one: `createImageBitmap(file, {imageOrientation: 'from-image'})`, canvas filled with `#F7F9FA`, `toBlob('image/jpeg', 0.85)`. Redrawing is what removes location data.
- [ ] **Step 4:** Run `npm test -- files`. Expected: PASS.
- [ ] **Step 5:** In a real browser, prepare a phone photo containing GPS data and taken sideways. Expected: upright, and no `Exif` text in the output bytes.
- [ ] **Step 6:** `git add public/files.js tests/files.test.js && git commit -m "Prepare photos and songs for upload"`

---

### Task 7: Sender page

**Files:** Create `public/index.html`, `public/maker.css`, `public/maker.js`, `public/send.js`; Test `tests/send.test.js`, `tests/maker.test.js` (jsdom)

**Interfaces**
- Consumes: Tasks 2, 4, 6 and Task 5's preview messages.
- Produces `sendGift({fields, photo: Blob|null, song: {file, ext}|null}, {fetch, put, onProgress(0..1)}): Promise<{giftUrl, deleteUrl}>`, where `put(url, blob, onProgress)` uses `XMLHttpRequest` for upload progress. Addresses are `<origin>/g/<id>` and `<origin>/xoa/<id>#<key>`.

- [ ] **Step 1: Write failing `sendGift` tests:** call order is uploads, PUTs, gifts; text-only gifts make no PUT; a failed PUT rejects and never calls `/api/gifts`; 429 rejects with `code: 'limit'`; 400 carries `errors`; progress is weighted by bytes and never goes down; exact `giftUrl` and `deleteUrl`.
- [ ] **Step 2: Write failing page tests:**

| Test | Assertion |
|---|---|
| start | fields hold `FIELDS` starting values; message empty; caption hidden |
| create with empty message | "Hãy viết lời chúc." beside the field, linked by `aria-describedby`; field focused; nothing sent |
| 1,501 characters | "Tối đa 1.500 ký tự." |
| photo added / removed | caption shown / hidden; old object address revoked |
| bad photo type, size, unreadable | "Chọn ảnh JPEG, PNG hoặc WebP." / "Ảnh tối đa 10 MB." / "Không đọc được ảnh này. Chọn ảnh khác." |
| bad song type, size, unreadable | "Chọn tệp MP3 hoặc M4A." / "Bài hát tối đa 15 MB." / "Không đọc được bài hát này. Chọn tệp khác." |
| create tapped twice | `sendGift` called once; fields locked while sending |
| failure | "Chưa tạo được liên kết. Nội dung của bạn vẫn còn." and "Thử lại"; entries intact |
| daily limit | "Hôm nay đã tạo quá nhiều quà từ mạng này. Thử lại vào ngày mai." |
| success | both links shown; the gift link comes first and is focused |
| no `navigator.share` | share button absent |
| copy refused | link text is selected; "Nhấn giữ để sao chép." |
| leaving while sending, or before the delete link is copied | `beforeunload` is prevented |

- [ ] **Step 3:** Run `npm test -- send maker`. Expected: FAIL.
- [ ] **Step 4: Implement `send.js` and the page.** Labels as in the spec's field table; page heading "Thêu một chiếc khăn". Message hint: "Ví dụ: Cảm ơn em vì đã luôn ở bên anh." Song note: "Chỉ dùng bài hát bạn có quyền chia sẻ." Beside the create button: "Ai có liên kết đều mở được quà. Quà tự xóa sau 90 ngày." Delete link: "Liên kết xóa quà, chỉ dành cho bạn. Hãy lưu lại, vì trang này không hiện lại được." A retry starts a fresh upload.
- [ ] **Step 5: Preview.** Iframe of `/gift.html?preview`, updated 300 ms after typing stops, using object addresses for files. From 1000 px wide it sits beside the form in a phone-shaped frame; below that "Xem trước" opens it full screen in a `<dialog>` with "Đóng", which also stops the song. "Gấp lại" reloads it.
- [ ] **Step 6:** Run `npm test`. Expected: PASS.
- [ ] **Step 7: Look at it** at 320x568, 375x812 and 1280x800. Go through it by keyboard only. Expected: visible focus everywhere, no sideways scrolling, one main button.
- [ ] **Step 8:** `git add public tests && git commit -m "Add the page for making a gift"`

---

### Task 8: Delete page

**Files:** Create `public/delete.html`, `public/delete.js`; Test `tests/delete.test.js` (jsdom)

**Interfaces — Consumes:** `DELETE /api/gifts/<id>` with `X-Gift-Key` taken from the address after `#`.

- [ ] **Step 1: Write failing tests:** opening the page sends nothing; heading "Xóa món quà này?"; "Xóa quà" sends one request even when tapped twice; 204 shows "Đã xóa quà. Liên kết không còn mở được."; 404 shows "Món quà này không còn ở đây."; a network failure shows "Chưa xóa được. Quà vẫn còn." and "Thử lại"; a missing key shows "Liên kết xóa chưa đầy đủ. Hãy sao chép lại toàn bộ liên kết." and no button.
- [ ] **Step 2:** Run `npm test -- delete`. Expected: FAIL.
- [ ] **Step 3:** Implement, styled with `maker.css`.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5:** `git add public tests && git commit -m "Add the page for deleting a gift"`

---

### Task 9: Switch over and check on real phones

**Files:** Delete `flower.png`; Create `README.md`

- [ ] **Step 1: Make sure the owner has a copy of `flower.png` and their message** before removing the photo. The message is in the first commit on this branch.
- [ ] **Step 2:** `git rm flower.png`. Run `grep -rnE "flower.png|DisableDevtool|jquery" public api lib`. Expected: no matches.
- [ ] **Step 3: Write `README.md`:** what the site does, `npm test`, the store and `LIMIT_SECRET` it needs, how to remove a reported gift (delete `gifts/<id>/` in Vercel's storage screen), and that storage use can cost money.
- [ ] **Step 4:** Commit: `git add README.md && git commit -m "Move the original gift out of the project"`
- [ ] **Step 5: Deploy a preview and check on a real iPhone and a real Android phone**

| Check | Expected |
|---|---|
| Make a gift with photo and song on the phone | both links appear |
| Send through Zalo and Messenger, open inside each app | cloth opens; song plays after the tap |
| Chat link preview | general title, no photo or message |
| Copy and share buttons inside each app | work, or the link is selected |
| Paste the delete link in a chat | gift is still there |
| Delete, then open the gift | "Món quà này không còn ở đây." |
| Airplane mode, open a gift | "Chưa mở được khăn"; retry works afterwards |
| `/docs/`, `/tests/`, `/package.json`, `/lib/gifts.js` | 404 |
| `/test.html` | goes to the gift maker |

- [ ] **Step 6:** Show the owner the results and the plan's storage allowance on their Vercel account. Ask before pushing, merging or releasing.

## Storage findings

- Confirmed from Vercel's documentation on 2026-12-28: `ttlDays` (1 to 730) deletes a file automatically, at UTC midnight, never early. No clean-up job is needed.
- Confirmed from the same documentation: a plain `PUT` to a signed address is supported for a private store, and the file type is taken from the pathname's extension.
- Changed after review: uploads are signed with `ttlDays` 1 and extended to 91 with `setTtl` when the gift is made, so abandoned files go after about a day.
- Proved on the real private store on 2026-12-28:

| Check | Result |
|---|---|
| Browser `PUT` from the deployed site, photo and an MP3 reported as `application/octet-stream` | works; CORS allows any origin |
| M4A upload | 200, stored as `audio/mp4` |
| Second `PUT` to the same address; file over the size limit | refused (400; 403) |
| Reading a file without a signature | refused (403) |
| Expiry before / after the gift is made | about 1 day / 91 days |
| Song from its signed address | plays; range requests give 206 |
| Delete | gift gives 404, its files are gone |
| A signed file address fetched before deletion | can still answer from the cache right after deletion |

- Not yet checked: a real iPhone and Android phone, and Zalo and Messenger.
