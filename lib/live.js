import { blobStore } from './blob-store.js';
import { createGifts } from './gifts.js';
import { createRoutes } from './http.js';

export const routes = createRoutes(createGifts({ store: blobStore(), limitSecret: process.env.LIMIT_SECRET }));
