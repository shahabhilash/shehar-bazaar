import { Router } from 'express';
import { z } from 'zod';
import { supabaseAnon } from '../lib/supabase.js';
import { validate } from '../middleware/validate.js';

const router = Router();

const citiesQuerySchema = z.object({
  state: z.string().trim().min(1).optional(),
});

const areasQuerySchema = z.object({
  city: z.string().trim().min(1, 'city slug is required'),
});

router.get('/states', async (_req, res, next) => {
  try {
    const { data, error } = await supabaseAnon
      .from('states')
      .select('id, name, slug')
      .order('name');
    if (error) throw error;
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.get('/cities', validate(citiesQuerySchema, 'query'), async (req, res, next) => {
  try {
    const { state } = req.validated.query;

    if (!state) {
      const { data, error } = await supabaseAnon
        .from('cities')
        .select('id, name, slug')
        .order('name');
      if (error) throw error;
      return res.json(data);
    }

    const { data: stateRow, error: stateErr } = await supabaseAnon
      .from('states')
      .select('id')
      .eq('slug', state)
      .maybeSingle();
    if (stateErr) throw stateErr;
    if (!stateRow) {
      return res.status(404).json({ error: 'State not found' });
    }

    const { data, error } = await supabaseAnon
      .from('cities')
      .select('id, name, slug')
      .eq('state_id', stateRow.id)
      .order('name');
    if (error) throw error;
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.get('/areas', validate(areasQuerySchema, 'query'), async (req, res, next) => {
  try {
    const { city } = req.validated.query;

    const { data: cityRow, error: cityErr } = await supabaseAnon
      .from('cities')
      .select('id')
      .eq('slug', city)
      .maybeSingle();
    if (cityErr) throw cityErr;
    if (!cityRow) {
      return res.status(404).json({ error: 'City not found' });
    }

    const { data, error } = await supabaseAnon
      .from('areas')
      .select('id, name, slug')
      .eq('city_id', cityRow.id)
      .order('name');
    if (error) throw error;
    res.json(data);
  } catch (err) {
    next(err);
  }
});

export default router;
