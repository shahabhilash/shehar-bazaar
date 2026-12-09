import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { supabaseAnon } from '../lib/supabase.js';
import { embedText, toPgVector } from '../lib/embeddings.js';
import { optionalAuth, requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

const router = Router();

const PUBLIC_LISTING_SELECT = `
  id, type, title, slug, description, price, images, status, created_at,
  country:countries(id, name, slug),
  state:states(id, name, slug),
  city:cities(id, name, slug),
  area:areas(id, name, slug),
  category:categories!listings_category_id_fkey(id, name, slug),
  subcategory:categories!listings_subcategory_id_fkey(id, name, slug)
`;

const optionalPrice = z.preprocess(
  (v) => (v === '' || v === null || v === undefined ? undefined : v),
  z.coerce.number().min(0, 'Price must be 0 or greater').optional()
);

const listQuerySchema = z
  .object({
    q: z.string().trim().max(120).optional(),
    category: z.string().trim().min(1).optional(),
    subcategory: z.string().trim().min(1).optional(),
    city: z.string().trim().min(1).optional(),
    minPrice: optionalPrice,
    maxPrice: optionalPrice,
    sort: z.enum(['newest', 'price_asc', 'price_desc', 'relevance']).default('newest'),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(12),
  })
  .refine(
    (q) => q.minPrice === undefined || q.maxPrice === undefined || q.minPrice <= q.maxPrice,
    { message: 'minPrice cannot exceed maxPrice', path: ['minPrice'] }
  );

const httpUrlSchema = z
  .string()
  .trim()
  .url('Each image must be a valid URL')
  .refine((u) => /^https?:\/\//i.test(u), 'Image URLs must use http or https');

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
  images: z.array(httpUrlSchema).max(5, 'Maximum 5 images allowed').default([]),
});

const statusUpdateSchema = z.object({
  status: z.enum(['active', 'sold', 'hidden']),
});

const idParamSchema = z.object({
  id: z.string().uuid('Invalid listing ID'),
});

const slugParamSchema = z.object({
  slug: z.string().trim().min(1, 'Invalid listing slug').max(120),
});

function slugify(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

router.get('/', optionalAuth, validate(listQuerySchema, 'query'), async (req, res, next) => {
  try {
    const { q, category, subcategory, city, minPrice, maxPrice, sort, page, limit } =
      req.validated.query;

    let cityRow = null;
    if (city) {
      const { data, error } = await supabaseAnon
        .from('cities')
        .select('id, name, slug')
        .eq('slug', city)
        .maybeSingle();
      if (error) throw error;
      if (!data) return res.status(404).json({ error: 'City not found' });
      cityRow = data;
    }

    let categoryRow = null;
    if (category) {
      const { data, error } = await supabaseAnon
        .from('categories')
        .select('id, name, slug')
        .is('parent_id', null)
        .eq('slug', category)
        .maybeSingle();
      if (error) throw error;
      if (!data) return res.status(404).json({ error: 'Category not found' });
      categoryRow = data;
    }

    let subcategoryRow = null;
    if (subcategory) {
      const { data, error } = await supabaseAnon
        .from('categories')
        .select('id, name, slug, parent_id')
        .not('parent_id', 'is', null)
        .eq('slug', subcategory)
        .maybeSingle();
      if (error) throw error;
      if (!data) return res.status(404).json({ error: 'Subcategory not found' });
      subcategoryRow = data;
    }

    if (q) {
      const queryVec = toPgVector(embedText(q));
      const { data: semRows, error: semErr } = await req.db
        .rpc('semantic_search_listings', {
          p_query_embedding: queryVec,
          p_city_id: cityRow?.id || null,
          p_category_id: categoryRow?.id || null,
          p_limit: 50,
        })
        .select(PUBLIC_LISTING_SELECT);

      if (semErr) throw semErr;

      let filtered = (semRows || []).filter((item) => {
        if (subcategoryRow && item.subcategory?.id !== subcategoryRow.id) return false;
        if (minPrice !== undefined && Number(item.price) < minPrice) return false;
        if (maxPrice !== undefined && Number(item.price) > maxPrice) return false;
        return true;
      });

      if (sort === 'price_asc') {
        filtered = [...filtered].sort((a, b) => Number(a.price) - Number(b.price));
      } else if (sort === 'price_desc') {
        filtered = [...filtered].sort((a, b) => Number(b.price) - Number(a.price));
      }

      const total = filtered.length;
      const from = (page - 1) * limit;
      return res.json({
        items: filtered.slice(from, from + limit),
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
        meta: {
          q,
          city: cityRow,
          category: categoryRow,
          subcategory: subcategoryRow,
        },
      });
    }

    let query = req.db
      .from('listings')
      .select(PUBLIC_LISTING_SELECT, { count: 'exact' })
      .eq('status', 'active');

    if (cityRow) query = query.eq('city_id', cityRow.id);
    if (categoryRow) query = query.eq('category_id', categoryRow.id);
    if (subcategoryRow) query = query.eq('subcategory_id', subcategoryRow.id);
    if (minPrice !== undefined) query = query.gte('price', minPrice);
    if (maxPrice !== undefined) query = query.lte('price', maxPrice);

    if (sort === 'price_asc') {
      query = query.order('price', { ascending: true }).order('created_at', { ascending: false });
    } else if (sort === 'price_desc') {
      query = query.order('price', { ascending: false }).order('created_at', { ascending: false });
    } else {
      query = query.order('created_at', { ascending: false });
    }

    const from = (page - 1) * limit;
    const to = from + limit - 1;
    const { data, count, error } = await query.range(from, to);
    if (error) throw error;

    const total = count || 0;
    res.json({
      items: data || [],
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      meta: {
        city: cityRow,
        category: categoryRow,
        subcategory: subcategoryRow,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/mine', requireAuth, async (req, res, next) => {
  try {
    const { data, error } = await req.db
      .from('listings')
      .select(PUBLIC_LISTING_SELECT)
      .eq('user_id', req.user.id)
      .order('created_at', { ascending: false });

    if (error) throw error;
    res.json(data || []);
  } catch (err) {
    next(err);
  }
});

router.get('/:slug', optionalAuth, validate(slugParamSchema, 'params'), async (req, res, next) => {
  try {
    const { slug } = req.validated.params;
    const { data, error } = await req.db
      .from('listings')
      .select(`${PUBLIC_LISTING_SELECT}, user_id`)
      .eq('slug', slug)
      .maybeSingle();

    if (error) throw error;
    if (!data) {
      return res.status(404).json({ error: 'Listing not found' });
    }

    const { user_id: ownerId, ...publicListing } = data;
    res.json({
      ...publicListing,
      isOwner: Boolean(req.user && req.user.id === ownerId),
      seller: {
        label: 'Verified Seller',
        phone: req.user ? '+91 98765 43210' : null,
      },
    });
  } catch (err) {
    next(err);
  }
});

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

    const [countryRes, areaRes, subRes] = await Promise.all([
      supabaseAnon
        .from('countries')
        .select('id')
        .eq('slug', country.toLowerCase())
        .maybeSingle(),
      supabaseAnon
        .from('areas')
        .select('id, city:cities!inner(id, state:states!inner(id, country_id))')
        .eq('id', area_id)
        .maybeSingle(),
      supabaseAnon
        .from('categories')
        .select('id, parent_id')
        .eq('id', subcategory_id)
        .maybeSingle(),
    ]);

    if (countryRes.error) throw countryRes.error;
    if (areaRes.error) throw areaRes.error;
    if (subRes.error) throw subRes.error;

    if (!countryRes.data) {
      return res.status(400).json({ error: `Unknown country: ${country}` });
    }

    const areaNode = areaRes.data;
    if (
      !areaNode ||
      areaNode.city?.id !== city_id ||
      areaNode.city?.state?.id !== state_id ||
      areaNode.city?.state?.country_id !== countryRes.data.id
    ) {
      return res.status(400).json({ error: 'Invalid state, city, and area combination' });
    }

    if (!subRes.data || subRes.data.parent_id !== category_id) {
      return res.status(400).json({ error: 'Invalid category and subcategory combination' });
    }

    const suffix = crypto.randomBytes(2).toString('hex');
    const slug = `${slugify(title) || 'listing'}-${suffix}`;
    const embedding = toPgVector(embedText(`${title} ${description}`));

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
        country_id: countryRes.data.id,
        state_id,
        city_id,
        area_id,
        price,
        images,
        embedding,
      })
      .select('id, slug, title, type, price, status, created_at')
      .single();

    if (error) throw error;
    res.status(201).json(data);
  } catch (err) {
    next(err);
  }
});

router.patch(
  '/:id',
  requireAuth,
  validate(idParamSchema, 'params'),
  validate(statusUpdateSchema),
  async (req, res, next) => {
    try {
      const { id } = req.validated.params;

      const { data, error } = await req.db
        .from('listings')
        .update({ status: req.body.status })
        .eq('id', id)
        .eq('user_id', req.user.id)
        .select('id, slug, status')
        .maybeSingle();

      if (error) throw error;
      if (!data) {
        return res.status(404).json({ error: 'Listing not found' });
      }
      res.json(data);
    } catch (err) {
      next(err);
    }
  }
);

router.delete('/:id', requireAuth, validate(idParamSchema, 'params'), async (req, res, next) => {
  try {
    const { id } = req.validated.params;

    const { data, error } = await req.db
      .from('listings')
      .delete()
      .eq('id', id)
      .eq('user_id', req.user.id)
      .select('id')
      .maybeSingle();

    if (error) throw error;
    if (!data) {
      return res.status(404).json({ error: 'Listing not found' });
    }
    res.json({ deleted: true, id: data.id });
  } catch (err) {
    next(err);
  }
});

export default router;
