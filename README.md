# Thêu một chiếc khăn

Make an embroidered handkerchief for someone: a message, a photo and a song,
sent as a private link. The site is in Vietnamese.

| Address | Page |
|---|---|
| `/` | Make a gift |
| `/g/<id>` | Open a gift |
| `/xoa/<id>#<key>` | Delete a gift (only its sender has this link) |

Gifts delete themselves after 90 days. Anyone with a gift's link can open it.

## Work on it

Node 22 or newer.

```bash
npm install
```

```bash
npm test
```

The pages are plain files in `public/`, with no build step. The server routes are
in `api/`, and the rules they follow are in `lib/gifts.js`.

## Run it on Vercel

The project needs:

- a **private** Vercel Blob store connected to it, for messages, photos and songs
- `LIMIT_SECRET`, an environment variable holding a long random value. It
  scrambles visitors' addresses for the daily limit of 20 gifts per connection.
  Without it, the server routes do not start.

Storage, uploads and downloads count towards the Vercel plan and can cost money.
Check the project's usage in Vercel from time to time.

The project is not connected to GitHub, so pushing does not release anything. To
release the current folder:

```bash
npx vercel deploy --prod
```

## Remove a reported gift

The gift's id is the part of its link after `/g/`. In Vercel, open the Blob store
and delete the folder `gifts/<id>/`.
