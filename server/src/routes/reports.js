import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

const router = Router();

const reportSchema = z.object({
  listingId: z.string().uuid('Valid listingId is required'),
  reason: z.string().trim().min(3, 'Please select or enter a reason').max(500),
});

router.post('/', requireAuth, validate(reportSchema), async (req, res, next) => {
  try {
    const { listingId, reason } = req.body;

    const { error } = await req.db.from('reports').insert({
      listing_id: listingId,
      user_id: req.user.id,
      reason,
    });

    if (error) {
      if (error.code === '23505') {
        return res.status(409).json({
          error: 'You have already reported this listing.',
        });
      }
      throw error;
    }

    res.status(201).json({
      reported: true,
      message: 'Report submitted. Thank you for helping keep Shehar Bazaar safe.',
    });
  } catch (err) {
    next(err);
  }
});

export default router;
