import { useEffect, useMemo, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api.js';
import { formatINR } from '../lib/format.js';
import CascadingSelect from '../components/CascadingSelect.jsx';

function isValidHttpUrl(value) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export default function PostPage() {
  const navigate = useNavigate();

  const [type, setType] = useState('product');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');

  const [locValues, setLocValues] = useState({ state: '', city: '', area: '' });
  const [locObjects, setLocObjects] = useState({ state: null, city: null, area: null });

  const [catValues, setCatValues] = useState({ category: '', subcategory: '' });
  const [imageUrls, setImageUrls] = useState(['']);

  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiNotice, setAiNotice] = useState('');
  const [priceHint, setPriceHint] = useState(null);

  const [fieldErrors, setFieldErrors] = useState({});
  const [apiError, setApiError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!catValues.subcategory) {
      setPriceHint(null);
      return;
    }

    let active = true;
    api
      .get('/api/ai/price-hint', {
        params: {
          subcategory_id: catValues.subcategory,
          city_id: locObjects.city?.id || undefined,
        },
      })
      .then((res) => {
        if (active) setPriceHint(res.data);
      })
      .catch(() => {
        if (active) setPriceHint(null);
      });

    return () => {
      active = false;
    };
  }, [catValues.subcategory, locObjects.city?.id]);

  async function handleAiSuggest() {
    const prompt = aiPrompt.trim();
    if (prompt.length < 3) {
      setAiNotice('Type a few words first (e.g., "2021 Royal Enfield Classic 350 18k km Vijay Nagar").');
      return;
    }

    setAiLoading(true);
    setAiNotice('');
    setApiError('');

    try {
      const { data } = await api.post('/api/ai/suggest', { prompt });
      setType(data.type || 'product');
      setTitle(data.title || '');
      setDescription(data.description || '');
      if (data.suggestedPrice) {
        setPrice(String(data.suggestedPrice));
      }
      if (data.category_id && data.subcategory_id) {
        setCatValues({ category: data.category_id, subcategory: data.subcategory_id });
      }
      if (data.stateSlug) {
        setLocValues({
          state: data.stateSlug,
          city: data.citySlug || '',
          area: data.areaSlug || '',
        });
        // Resolve IDs for pre-filled location so submit works without re-toggling
        const statesRes = await api.get('/api/locations/states');
        const stObj = (statesRes.data || []).find((s) => s.slug === data.stateSlug) || null;
        let ctObj = null;
        let arObj = null;
        if (stObj && data.citySlug) {
          const citiesRes = await api.get('/api/locations/cities', {
            params: { state: stObj.slug },
          });
          ctObj = (citiesRes.data || []).find((c) => c.slug === data.citySlug) || null;
        }
        if (ctObj && data.areaSlug) {
          const areasRes = await api.get('/api/locations/areas', {
            params: { city: ctObj.slug },
          });
          arObj = (areasRes.data || []).find((a) => a.slug === data.areaSlug) || null;
        }
        setLocObjects({ state: stObj, city: ctObj, area: arObj });
      }
      setFieldErrors({});
      setAiNotice(
        `Auto-filled via ${data.source === 'gemini' ? 'Gemini AI' : 'Smart Parser'}. Review details and add photos below!`
      );
    } catch (err) {
      setAiNotice(err.response?.data?.error || 'Could not auto-fill from that note.');
    } finally {
      setAiLoading(false);
    }
  }

  const locationLevels = useMemo(
    () => [
      {
        name: 'state',
        label: 'State',
        valueKey: 'slug',
        placeholder: 'Select state',
        loadOptions: () => api.get('/api/locations/states').then((r) => r.data),
      },
      {
        name: 'city',
        label: 'City',
        valueKey: 'slug',
        placeholder: 'Select city',
        loadOptions: (stateSlug) =>
          api.get('/api/locations/cities', { params: { state: stateSlug } }).then((r) => r.data),
      },
      {
        name: 'area',
        label: 'Area',
        valueKey: 'slug',
        placeholder: 'Select area',
        loadOptions: (citySlug) =>
          api.get('/api/locations/areas', { params: { city: citySlug } }).then((r) => r.data),
      },
    ],
    []
  );

  const categoryLevels = useMemo(
    () => [
      {
        name: 'category',
        label: 'Category',
        valueKey: 'id',
        placeholder: 'Select category',
        loadOptions: () => api.get('/api/categories').then((r) => r.data),
      },
      {
        name: 'subcategory',
        label: 'Subcategory',
        valueKey: 'id',
        placeholder: 'Select subcategory',
        getOptions: (_catId, categoryObj) => categoryObj?.subcategories || [],
      },
    ],
    []
  );

  function handleImageChange(index, value) {
    setImageUrls((prev) => prev.map((item, idx) => (idx === index ? value : item)));
  }

  function addImageField() {
    if (imageUrls.length < 5) {
      setImageUrls((prev) => [...prev, '']);
    }
  }

  function removeImageField(index) {
    setImageUrls((prev) => (prev.length === 1 ? [''] : prev.filter((_, idx) => idx !== index)));
  }

  function validateForm() {
    const errs = {};

    if (title.trim().length < 3) {
      errs.title = 'Name must be at least 3 characters.';
    }
    if (description.trim().length < 10) {
      errs.description = 'Detail must be at least 10 characters.';
    }
    const numPrice = Number(price);
    if (price === '' || Number.isNaN(numPrice) || numPrice < 0) {
      errs.price = 'Enter a valid price (0 or higher).';
    }

    if (!locObjects.state?.id) errs.state = 'Select a state.';
    if (!locObjects.city?.id) errs.city = 'Select a city.';
    if (!locObjects.area?.id) errs.area = 'Select an area.';

    if (!catValues.category) errs.category = 'Select a category.';
    if (!catValues.subcategory) errs.subcategory = 'Select a subcategory.';

    const nonEmptyUrls = imageUrls.map((u) => u.trim()).filter(Boolean);
    const badUrlIdx = nonEmptyUrls.findIndex((u) => !isValidHttpUrl(u));
    if (badUrlIdx !== -1) {
      errs.images = 'All image URLs must start with http:// or https://.';
    }

    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setApiError('');

    if (!validateForm()) return;

    setSubmitting(true);
    try {
      const cleanedImages = imageUrls.map((u) => u.trim()).filter(Boolean);
      const { data } = await api.post('/api/listings', {
        type,
        title: title.trim(),
        description: description.trim(),
        price: Number(price),
        country: 'india',
        state_id: locObjects.state.id,
        city_id: locObjects.city.id,
        area_id: locObjects.area.id,
        category_id: catValues.category,
        subcategory_id: catValues.subcategory,
        images: cleanedImages,
      });

      navigate(`/listing/${data.slug}`);
    } catch (err) {
      setApiError(err.response?.data?.error || err.message || 'Failed to post listing.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <Helmet>
        <title>Post an Ad | Shehar Bazaar</title>
      </Helmet>
      <div className="animate-fade-up max-w-2xl mx-auto bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-7 shadow-sm">
      <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">Post an Ad</h1>
      <p className="mt-1 text-sm text-slate-600">
        List a product or service in your city on Shehar Bazaar.
      </p>

      {apiError && (
        <div className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
          {apiError}
        </div>
      )}

      <div className="mt-5 p-4 rounded-2xl bg-gradient-to-r from-teal-50 to-emerald-50 border border-teal-200/80">
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="text-xs font-bold uppercase tracking-wide text-teal-800">
            AI Quick-Fill
          </span>
          <span className="text-[11px] text-teal-700">Auto-fills title, category &amp; price</span>
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={aiPrompt}
            onChange={(e) => setAiPrompt(e.target.value)}
            placeholder='e.g. "2021 Royal Enfield Classic 350 18k km Vijay Nagar"'
            className="flex-1 rounded-xl border border-teal-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
          />
          <button
            type="button"
            disabled={aiLoading}
            onClick={handleAiSuggest}
            className="px-4 py-2 rounded-xl bg-teal-700 text-white text-xs sm:text-sm font-semibold hover:bg-teal-800 disabled:opacity-50 active:scale-95 transition-all cursor-pointer shrink-0"
          >
            {aiLoading ? 'Filling...' : 'Auto-Fill Form'}
          </button>
        </div>
        {aiNotice && <p className="mt-2 text-xs font-medium text-teal-800">{aiNotice}</p>}
      </div>

      <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-6">
        <input type="hidden" name="country" value="india" />

        <div>
          <span className="block text-sm font-medium text-slate-700 mb-2">Listing Type</span>
          <div className="inline-flex rounded-lg border border-slate-300 p-1 bg-slate-50 gap-1">
            {['product', 'service'].map((option) => (
              <label
                key={option}
                className={`px-4 py-1.5 rounded-md text-sm font-medium capitalize cursor-pointer transition-colors ${
                  type === option
                    ? 'bg-teal-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <input
                  type="radio"
                  name="type"
                  value={option}
                  checked={type === option}
                  onChange={() => setType(option)}
                  className="sr-only"
                />
                {option}
              </label>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2">
            <label htmlFor="post-title" className="block text-sm font-medium text-slate-700 mb-1">
              Name
            </label>
            <input
              id="post-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Royal Enfield Classic 350 or Maths Tuition"
              className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 ${
                fieldErrors.title ? 'border-red-400' : 'border-slate-300'
              }`}
            />
            {fieldErrors.title && (
              <p className="mt-1 text-xs text-red-600">{fieldErrors.title}</p>
            )}
          </div>

          <div>
            <label htmlFor="post-price" className="block text-sm font-medium text-slate-700 mb-1">
              Price (₹)
            </label>
            <input
              id="post-price"
              type="number"
              min="0"
              step="1"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="0"
              className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 ${
                fieldErrors.price ? 'border-red-400' : 'border-slate-300'
              }`}
            />
            {fieldErrors.price && (
              <p className="mt-1 text-xs text-red-600">{fieldErrors.price}</p>
            )}
          </div>
        </div>

        {priceHint?.sampleCount >= 3 && priceHint.median && (
          <div className="-mt-3 text-xs flex flex-wrap items-center gap-2">
            <span className="text-slate-500">
              Suggested market range:{' '}
              <strong className="text-slate-700">
                {formatINR(priceHint.p25)} &ndash; {formatINR(priceHint.p75)}
              </strong>{' '}
              (median {formatINR(priceHint.median)})
            </span>
            {price !== '' && Number(price) > 0 && Number(price) < priceHint.median * 0.35 && (
              <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 font-semibold">
                Price is &gt;65% below avg — may show buyer caution
              </span>
            )}
          </div>
        )}

        <div>
          <label htmlFor="post-detail" className="block text-sm font-medium text-slate-700 mb-1">
            Detail
          </label>
          <textarea
            id="post-detail"
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe condition, age, features, or service details..."
            className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 ${
              fieldErrors.description ? 'border-red-400' : 'border-slate-300'
            }`}
          />
          {fieldErrors.description && (
            <p className="mt-1 text-xs text-red-600">{fieldErrors.description}</p>
          )}
        </div>

        <div>
          <h2 className="text-sm font-semibold text-slate-800 mb-2">Category</h2>
          <CascadingSelect
            levels={categoryLevels}
            values={catValues}
            onChange={(next) => setCatValues(next)}
            errors={fieldErrors}
            gridClassName="grid grid-cols-1 sm:grid-cols-2 gap-4"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-sm font-semibold text-slate-800">Location</h2>
            <span className="text-xs text-slate-500">Country: India</span>
          </div>
          <CascadingSelect
            levels={locationLevels}
            values={locValues}
            onChange={(next, selected) => {
              setLocValues(next);
              setLocObjects(selected);
            }}
            errors={fieldErrors}
            gridClassName="grid grid-cols-1 sm:grid-cols-3 gap-4"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-slate-700">Image URLs (up to 5)</span>
            {imageUrls.length < 5 && (
              <button
                type="button"
                onClick={addImageField}
                className="text-xs font-medium text-teal-700 hover:underline cursor-pointer"
              >
                + Add image URL
              </button>
            )}
          </div>

          <div className="space-y-3">
            {imageUrls.map((url, idx) => {
              const trimmed = url.trim();
              const showPreview = trimmed && isValidHttpUrl(trimmed);
              return (
                <div key={idx} className="flex flex-wrap sm:flex-nowrap items-center gap-2 sm:gap-3">
                  <input
                    type="url"
                    value={url}
                    onChange={(e) => handleImageChange(idx, e.target.value)}
                    placeholder={`https://example.com/photo-${idx + 1}.jpg`}
                    className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                  {showPreview && (
                    <img
                      src={trimmed}
                      alt={`Preview ${idx + 1}`}
                      className="w-12 h-10 object-cover rounded border border-slate-200 bg-slate-100 shrink-0"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                    />
                  )}
                  {(imageUrls.length > 1 || trimmed) && (
                    <button
                      type="button"
                      onClick={() => removeImageField(idx)}
                      className="text-xs text-slate-500 hover:text-red-600 px-2 py-1 cursor-pointer"
                      aria-label={`Remove image ${idx + 1}`}
                    >
                      Remove
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          {fieldErrors.images && (
            <p className="mt-1 text-xs text-red-600">{fieldErrors.images}</p>
          )}
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full py-2.5 rounded-lg bg-teal-600 text-white text-sm font-semibold hover:bg-teal-700 disabled:opacity-50 transition-colors cursor-pointer"
        >
          {submitting ? 'Posting listing...' : 'Post Listing'}
        </button>
      </form>
    </div>
    </>
  );
}
