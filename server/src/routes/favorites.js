import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
const uuidSchema = z.string().uuid('Invalid listing ID');

const LISTING_SELECT = `
  id, user_id, type, title, slug, description, price, images, status, created_at,
  city:cities(id, name, slug),
  area:areas(id, name, slug),
  category:categories!listings_category_id_fkey(id, name, slug),
  subcategory:categories!listings_subcategory_id_fkey(id, name, slug)
`;

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const { data, error } = await req.db
      .from('favorites')
      .select(`listing_id, created_at, listing:listings(${LISTING_SELECT})`)
      .eq('user_id', req.user.id)
      .order('created_at', { ascending: false });

    if (error) throw error;

    const items = (data || [])
      .map((row) => row.listing)
      .filter((listing) => listing && listing.status === 'active');

    res.json(items);
  } catch (err) {
    next(err);
  }
});

router.post('/:listingId', requireAuth, async (req, res, next) => {
  try {
    const parsed = uuidSchema.safeParse(req.params.listingId);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }

    const listingId = parsed.data;
    const { error } = await req.db
      .from('favorites')
      .upsert(
        { user_id: req.user.id, listing_id: listingId },
        { onConflict: 'user_id,listing_id' }
      );

    if (error) throw error;
    res.status(201).json({ favorited: true, listing_id: listingId });
  } catch (err) {
    next(err);
  }
});

router.delete('/:listingId', requireAuth, async (req, res, next) => {
  try {
    const parsed = uuidSchema.safeParse(req.params.listingId);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }

    const listingId = parsed.data;
    const { error } = await req.db
      .from('favorites')
      .delete()
      .eq('user_id', req.user.id)
      .eq('listing_id', listingId);

    if (error) throw error;
    res.json({ favorited: false, listing_id: listingId });
  } catch (err) {
    next(err);
  }
});

export default router;
