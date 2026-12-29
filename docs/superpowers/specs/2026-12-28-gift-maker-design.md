# Gift maker: design

Status: approved 2026-12-28

## Intent

Today the site holds one gift, typed into the page. The new sender page lets anyone make their own: add a message, a photo and a song, then send a link. The receiver taps the link and the embroidered handkerchief opens with those inside.

Assumed reason (not corrected so far): people want to give something more personal than a card, without code or an account.

**Decided by the owner:** anyone can make gifts; the sender adds music, a photo and a message; gifts are kept online, each with its own link.
**Everything else here is a proposal** the owner can change.

## Goals

- A first-time sender can make and send a gift from a phone without help.
- The receiver's experience stays as it is now: unfold, letter, photo.
- The sender sees the real handkerchief before sending it.
- Only someone with the link can open a gift.

## Non-goals

Accounts, a list of sent gifts, editing after sending, other themes, scheduled sending, read receipts, an admin screen, searching for or streaming songs.

## Must not happen

- One person's photo or message reaches someone who was not given the link.
- A gift opens half-broken because an upload failed.
- The receiver sees sender tools, adverts or sign-up prompts.

## Approaches considered

| | Trade-off | |
|---|---|---|
| A. Vercel file storage, one link per gift | Easiest to receive; the owner hosts strangers' files | **Chosen** |
| B. A single file the sender downloads | Nothing stored; opens badly from a phone chat | |
| C. Supabase | A real database; a second service for features nobody asked for | |

## Sender page (site home, `/`)

The home address currently shows "not found", so nothing is displaced. Text is in Vietnamese, in the handkerchief's existing style.

```
Phone                         Desktop
+----------------------+      +------------------+-------------+
| Thêu một chiếc khăn  |      | Thêu một chiếc   |  live       |
| Gửi đến  [Gửi em   ] |      | khăn             |  preview    |
| Dịp      [20/10    ] |      | (same fields)    |  of the     |
| Lời chúc [.........] |      |                  |  real       |
| Ký tên   [.........] |      |                  |  handkerchief
| Ảnh      [Chọn ảnh ] |      |                  |             |
| Bài hát  [Chọn nhạc] |      |                  |             |
| [Xem trước]          |      |                  |             |
| [Tạo liên kết]       |      | [Tạo liên kết]   |             |
+----------------------+      +------------------+-------------+
```

| Field | Starts as | Limit |
|---|---|---|
| Gửi đến (cover, line 1) | Gửi em | 20 characters |
| Dịp (cover, line 2) | 20/10 | 12 |
| Tiêu đề (letter heading) | Chúc mừng Ngày Phụ nữ Việt Nam! | 80 |
| Lời chúc (message), required | empty, with an example as a hint | 1,500 |
| Ký tên (sign-off) | Với tất cả tình yêu thương ❤️ | 80 |
| Ảnh (photo) | none | JPEG, PNG or WebP, 10 MB |
| Chú thích ảnh (caption), shown once a photo is added | Món quà đặc biệt dành tặng người phụ nữ tuyệt vời nhất! 🌹 | 120 |
| Bài hát (song) | none | MP3 or M4A, 15 MB |

- The message field starts empty so nobody sends the owner's personal words by accident.
- Preview needs no upload and includes the unfolding and the song.
- Photos are shrunk in the browser before upload to at most 2,000 px on the long side. This also removes hidden data such as where the photo was taken.
- A chosen photo or song can be played or viewed, replaced or removed.
- Beside the song: "Chỉ dùng bài hát bạn có quyền chia sẻ."
- Beside the create button: anyone with the link can open the gift, and it is deleted after 90 days.

**After "Tạo liên kết":** progress shows while files upload. Then the page shows:
1. The gift link, with "Sao chép" and the phone's own share menu where available.
2. A separate delete link, marked as only for the sender, with a warning that it cannot be shown again.

## Receiver page (`/g/<id>`)

The same three scenes, filled from the stored gift.

- No photo: "Xem ảnh" and the photo scene are absent.
- No song: no music button.
- The song starts on the tap that opens the cloth, since phones block sound before a tap. If it fails, the gift still opens.
- Text is always shown as plain text, never as page code. Line breaks in the message are kept.
- Any photo shape works, including landscape.
- While loading, the folded cloth is visible but cannot be opened yet.
- Link previews in chat show a general handkerchief title, never the photo or message.
- Search engines are told not to list gift pages.

## Delete page (`/xoa/<id>#<key>`)

Shows "Xóa món quà này?" and one button. Opening the link alone deletes nothing, because chat apps open links to preview them. Deleting removes the text, photo and song for good.

## What people see when something goes wrong

| Case | Behaviour |
|---|---|
| Message empty | Message beside the field; focus moves there |
| Wrong type or too large | Says the limit beside that field; other entries stay |
| Upload fails | No link is made; entries stay; "Thử lại" |
| Daily cap reached | Says to try again tomorrow; entries stay |
| Gift deleted, expired or mistyped | One shared page: "Món quà này không còn ở đây." |
| Receiver offline or service down | "Chưa mở được khăn" with "Thử lại"; never says the gift is gone |

## Privacy, limits and lifetime

- Gift ids and delete keys are random, at least 128 bits each. Only a hash of the delete key is stored.
- Files live in a private store. The gift page gets short-lived addresses for the photo and song.
- The server, not only the page, checks lengths, file types and sizes.
- Gifts and all their files expire 90 days after creation. Leftovers from abandoned uploads go the same way.
- At most 20 gifts a day from one internet connection. Many Vietnamese mobile users share a connection, so a lower number could block innocent people. The count uses a hashed address kept for one day.
- The owner can remove any reported gift from Vercel's storage screen using the id in its link.

## The owner's current gift

- Its message, sign-off and photo leave the site. The owner makes it again on the new page.
- The old address, `/test.html`, is live now and stops showing the gift. It redirects to the home page.
- `flower.png` leaves the project. It stays in the public project's history until that is cleaned, which is a separate decision and not part of this work.
- Unused files in `image/` are left alone.

## Constraints and building notes

- Stay with plain HTML, CSS and JavaScript plus small Vercel functions in `api/`, using `@vercel/blob`. No framework.
- Sender preview and receiver page share one copy of the handkerchief code.
- Browser uploads go straight to storage using signed, size-limited addresses.
- Documents and tests must not be served on the public site.
- Setup needed from the owner: a private Blob store connected to the Vercel project. Storage may cost money if use grows; check the plan's allowance before launch.

**Prove these first, before building screens:**
1. Vercel's docs list a `ttlDays` option for uploads. Confirm it deletes files as expected; otherwise use a daily clean-up job.
2. A browser can upload to a private store with a signed address from this site.
3. An iPhone can play a song from a signed address.

## Testing

- Automated: field checks, daily cap, create, read, delete with right and wrong keys, expired gifts, failed uploads, and text containing HTML.
- By hand on a real iPhone and Android phone: make a gift, share it through Zalo and Messenger, open it with sound, delete it.
- Gifts with no photo, no song, neither, the longest message, and a landscape photo.
- Keyboard use, visible focus, reduced motion.

## Left to the builder

File layout, exact wording of small labels, the format of the stored record, and the look of the preview on desktop within the current style.
