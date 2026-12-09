import { Router } from 'express';
import { z } from 'zod';
import { supabaseAnon } from '../lib/supabase.js';
import { optionalAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

const router = Router();

const eventSchema = z.object({
  listingId: z.string().uuid('Valid listingId is required'),
  type: z.enum(['view', 'favorite', 'contact', 'share']),
});

router.post('/', optionalAuth, validate(eventSchema), async (req, res, next) => {
  try {
    const { listingId, type } = req.body;

    // Attach user_id via req.db when signed in (for collaborative filtering); anon uses user_id=null.
    const db = req.user ? req.db : supabaseAnon;
    const { error } = await db.from('events').insert({
      listing_id: listingId,
      type,
      user_id: req.user ? req.user.id : null,
    });

    if (error) throw error;
    res.status(201).json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
