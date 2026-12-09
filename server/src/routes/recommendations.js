import { Router } from 'express';
import { z } from 'zod';
import { supabaseAnon } from '../lib/supabase.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

const router = Router();

const PUBLIC_LISTING_SELECT = `
  id, type, title, slug, description, price, images, status, created_at,
  city:cities(id, name, slug),
  area:areas(id, name, slug),
  category:categories!listings_category_id_fkey(id, name, slug),
  subcategory:categories!listings_subcategory_id_fkey(id, name, slug)
`;

const trendingQuerySchema = z.object({
  city: z.string().trim().min(1, 'city slug is required'),
  limit: z.coerce.number().int().min(1).max(20).default(8),
});

const similarQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(20).default(6),
});

const similarParamSchema = z.object({
  listingId: z.string().uuid('Invalid listing ID'),
});

const forYouQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(20).default(8),
});

router.get(
  '/for-you',
  requireAuth,
  validate(forYouQuerySchema, 'query'),
  async (req, res, next) => {
    try {
      const { limit } = req.validated.query;
      const { data, error } = await req.db
        .rpc('recommended_for_user', { p_user_id: req.user.id, p_limit: limit })
        .select(PUBLIC_LISTING_SELECT);

      if (error) throw error;
      res.json({ items: data || [] });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/trending', validate(trendingQuerySchema, 'query'), async (req, res, next) => {
  try {
    const { city, limit } = req.validated.query;

    const { data: cityRow, error: cityErr } = await supabaseAnon
      .from('cities')
      .select('id, name, slug')
      .eq('slug', city)
      .maybeSingle();

    if (cityErr) throw cityErr;
    if (!cityRow) {
      return res.status(404).json({ error: 'City not found' });
    }

    const { data, error } = await supabaseAnon
      .rpc('trending_in_city', { p_city_id: cityRow.id, p_limit: limit })
      .select(PUBLIC_LISTING_SELECT);

    if (error) throw error;
    res.json({ city: cityRow, items: data || [] });
  } catch (err) {
    next(err);
  }
});

router.get(
  '/similar/:listingId',
  validate(similarParamSchema, 'params'),
  validate(similarQuerySchema, 'query'),
  async (req, res, next) => {
    try {
      const { listingId } = req.validated.params;
      const { limit } = req.validated.query;

      const { data, error } = await supabaseAnon
        .rpc('similar_listings', { p_listing_id: listingId, p_limit: limit })
        .select(PUBLIC_LISTING_SELECT);

      if (error) throw error;
      res.json({ items: data || [] });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
