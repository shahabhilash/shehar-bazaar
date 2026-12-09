import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { supabaseAnon } from '../lib/supabase.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

const router = Router();

const createListingSchema = z.object({
  type: z.enum(['product', 'service']),
  title: z.string().trim().min(3, 'Name must be at least 3 characters').max(120),
  description: z.string().trim().min(10, 'Detail must be at least 10 characters').max(2000),
  price: z.coerce.number().min(0, 'Price must be 0 or greater'),
  country: z.string().trim().min(1).default('india'),
  state_id: z.string().uuid('State is required'),
  city_id: z.string().uuid('City is required'),
  area_id: z.string().uuid('Area is required'),
  category_id: z.string().uuid('Category is required'),
  subcategory_id: z.string().uuid('Subcategory is required'),
  images: z
    .array(z.string().trim().url('Each image must be a valid URL'))
    .max(5, 'Maximum 5 images allowed')
    .default([]),
});

function slugify(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

router.post('/', requireAuth, validate(createListingSchema), async (req, res, next) => {
  try {
    const {
      type,
      title,
      description,
      price,
      country,
      state_id,
      city_id,
      area_id,
      category_id,
      subcategory_id,
      images,
    } = req.body;

    const { data: countryRow, error: countryErr } = await supabaseAnon
      .from('countries')
      .select('id')
      .eq('slug', country.toLowerCase())
      .maybeSingle();
    if (countryErr) throw countryErr;
    if (!countryRow) {
      return res.status(400).json({ error: `Unknown country: ${country}` });
    }

    const suffix = crypto.randomBytes(2).toString('hex');
    const slug = `${slugify(title) || 'listing'}-${suffix}`;

    const { data, error } = await req.db
      .from('listings')
      .insert({
        user_id: req.user.id,
        type,
        title,
        slug,
        description,
        category_id,
        subcategory_id,
        country_id: countryRow.id,
        state_id,
        city_id,
        area_id,
        price,
        images,
      })
      .select('id, slug, title, type, price, status, created_at')
      .single();

    if (error) throw error;
    res.status(201).json(data);
  } catch (err) {
    next(err);
  }
});

export default router;
