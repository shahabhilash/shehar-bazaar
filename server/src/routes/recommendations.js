import { Router } from 'express';
import { z } from 'zod';
import { supabaseAnon } from '../lib/supabase.js';
import { validate } from '../middleware/validate.js';

const router = Router();

const LISTING_SELECT = `
  id, user_id, type, title, slug, description, price, images, status, created_at,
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

const uuidSchema = z.string().uuid('Invalid listing ID');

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
      .select(LISTING_SELECT);

    if (error) throw error;
    res.json({ city: cityRow, items: data || [] });
  } catch (err) {
    next(err);
  }
});

router.get(
  '/similar/:listingId',
  validate(similarQuerySchema, 'query'),
  async (req, res, next) => {
    try {
      const parsedId = uuidSchema.safeParse(req.params.listingId);
      if (!parsedId.success) {
        return res.status(400).json({ error: parsedId.error.issues[0].message });
      }

      const { limit } = req.validated.query;
      const { data, error } = await supabaseAnon
        .rpc('similar_listings', { p_listing_id: parsedId.data, p_limit: limit })
        .select(LISTING_SELECT);

      if (error) throw error;
      res.json({ items: data || [] });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
