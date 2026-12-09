import { Router } from 'express';
import { supabaseAnon } from '../lib/supabase.js';

const router = Router();

router.get('/', async (_req, res, next) => {
  try {
    const { data, error } = await supabaseAnon
      .from('categories')
      .select('id, parent_id, name, slug')
      .order('name');
    if (error) throw error;

    const byParent = new Map();
    const roots = [];

    for (const row of data) {
      if (row.parent_id === null) {
        roots.push({
          id: row.id,
          name: row.name,
          slug: row.slug,
          subcategories: [],
        });
      } else {
        const list = byParent.get(row.parent_id) || [];
        list.push({ id: row.id, name: row.name, slug: row.slug });
        byParent.set(row.parent_id, list);
      }
    }

    for (const root of roots) {
      root.subcategories = byParent.get(root.id) || [];
    }

    res.json(roots);
  } catch (err) {
    next(err);
  }
});

export default router;
