import { useEffect, useRef, useState } from 'react';

export default function CascadingSelect({
  levels,
  values,
  onChange,
  errors = {},
  gridClassName = 'grid grid-cols-1 sm:grid-cols-2 gap-4',
}) {
  const [optionsByLevel, setOptionsByLevel] = useState(() =>
    levels.map((lvl) => lvl.options || [])
  );
  const [loadingByLevel, setLoadingByLevel] = useState(() => levels.map(() => false));
  const [selectedByLevel, setSelectedByLevel] = useState(() => levels.map(() => null));
  const [loadError, setLoadError] = useState('');
  const requestTokens = useRef(levels.map(() => 0));

  useEffect(() => {
    const first = levels[0];
    if (!first?.loadOptions) return;

    let active = true;
    setLoadError('');
    setLoadingByLevel((prev) => prev.map((v, idx) => (idx === 0 ? true : v)));

    first
      .loadOptions()
      .then((opts) => {
        if (!active) return;
        setOptionsByLevel((prev) => prev.map((v, idx) => (idx === 0 ? opts || [] : v)));
      })
      .catch(() => {
        if (active) setLoadError(`Failed to load ${first.label.toLowerCase()} options.`);
      })
      .finally(() => {
        if (!active) return;
        setLoadingByLevel((prev) => prev.map((v, idx) => (idx === 0 ? false : v)));
      });

    return () => {
      active = false;
    };
  }, []);

  // Sync externally updated parent values (e.g., AI Quick-Fill) into child options.
  useEffect(() => {
    levels.forEach((level, idx) => {
      const nextLevel = levels[idx + 1];
      if (!nextLevel) return;

      const parentVal = values[level.name];
      if (!parentVal) return;

      const valueKey = level.valueKey || 'id';
      const parentOpts = optionsByLevel[idx] || [];
      const parentObj =
        parentOpts.find((opt) => String(opt[valueKey]) === String(parentVal)) || null;
      if (!parentObj) return;

      if (selectedByLevel[idx]?.[valueKey] === parentObj[valueKey]) return;

      setSelectedByLevel((prev) => prev.map((v, i) => (i === idx ? parentObj : v)));

      if (nextLevel.getOptions) {
        const derived = nextLevel.getOptions(parentVal, parentObj) || [];
        setOptionsByLevel((prev) => prev.map((opts, i) => (i === idx + 1 ? derived : opts)));
      } else if (nextLevel.loadOptions) {
        const token = (requestTokens.current[idx + 1] += 1);
        nextLevel
          .loadOptions(parentVal, parentObj)
          .then((fetched) => {
            if (requestTokens.current[idx + 1] === token) {
              setOptionsByLevel((prev) =>
                prev.map((opts, i) => (i === idx + 1 ? fetched || [] : opts))
              );
            }
          })
          .catch(() => {});
      }
    });
  }, [values, optionsByLevel]);

  async function handleSelectChange(levelIndex, nextValue) {
    const level = levels[levelIndex];
    const valueKey = level.valueKey || 'id';
    const currentOptions = optionsByLevel[levelIndex] || [];
    const selectedOption =
      currentOptions.find((opt) => String(opt[valueKey]) === String(nextValue)) || null;

    const nextValues = { ...values, [level.name]: nextValue };
    const nextSelected = [...selectedByLevel];
    nextSelected[levelIndex] = selectedOption;

    // Reset all child levels whenever a parent selection changes.
    for (let i = levelIndex + 1; i < levels.length; i += 1) {
      nextValues[levels[i].name] = '';
      nextSelected[i] = null;
      requestTokens.current[i] += 1;
    }

    setSelectedByLevel(nextSelected);
    setOptionsByLevel((prev) =>
      prev.map((opts, idx) => (idx > levelIndex ? [] : opts))
    );

    const selectedMap = {};
    levels.forEach((lvl, idx) => {
      selectedMap[lvl.name] = nextSelected[idx];
    });
    onChange(nextValues, selectedMap);

    const nextLevelIndex = levelIndex + 1;
    const nextLevel = levels[nextLevelIndex];
    if (!nextLevel || !nextValue) return;

    if (nextLevel.getOptions) {
      const derived = nextLevel.getOptions(nextValue, selectedOption) || [];
      setOptionsByLevel((prev) =>
        prev.map((opts, idx) => (idx === nextLevelIndex ? derived : opts))
      );
      return;
    }

    if (nextLevel.loadOptions) {
      const token = (requestTokens.current[nextLevelIndex] += 1);
      setLoadError('');
      setLoadingByLevel((prev) =>
        prev.map((v, idx) => (idx === nextLevelIndex ? true : v))
      );

      try {
        const fetched = await nextLevel.loadOptions(nextValue, selectedOption);
        if (requestTokens.current[nextLevelIndex] !== token) return;
        setOptionsByLevel((prev) =>
          prev.map((opts, idx) => (idx === nextLevelIndex ? fetched || [] : opts))
        );
      } catch {
        if (requestTokens.current[nextLevelIndex] === token) {
          setLoadError(`Failed to load ${nextLevel.label.toLowerCase()} options.`);
        }
      } finally {
        if (requestTokens.current[nextLevelIndex] === token) {
          setLoadingByLevel((prev) =>
            prev.map((v, idx) => (idx === nextLevelIndex ? false : v))
          );
        }
      }
    }
  }

  return (
    <div>
      {loadError && <p className="mb-2 text-xs text-red-600">{loadError}</p>}
      <div className={gridClassName}>
      {levels.map((level, idx) => {
        const valueKey = level.valueKey || 'id';
        const labelKey = level.labelKey || 'name';
        const parentSelected = idx === 0 || Boolean(values[levels[idx - 1].name]);
        const isLoading = loadingByLevel[idx];
        const disabled = !parentSelected || isLoading;
        const options = optionsByLevel[idx] || [];
        const fieldError = errors[level.name];

        return (
          <div key={level.name}>
            <label
              htmlFor={`cs-${level.name}`}
              className="block text-sm font-medium text-slate-700 mb-1"
            >
              {level.label}
            </label>
            <select
              id={`cs-${level.name}`}
              value={values[level.name] || ''}
              disabled={disabled}
              onChange={(e) => handleSelectChange(idx, e.target.value)}
              className={`w-full rounded-lg border px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:bg-slate-100 disabled:text-slate-400 ${
                fieldError ? 'border-red-400' : 'border-slate-300'
              }`}
            >
              <option value="">
                {isLoading ? 'Loading...' : level.placeholder || `Select ${level.label}`}
              </option>
              {options.map((opt) => (
                <option key={opt[valueKey]} value={opt[valueKey]}>
                  {opt[labelKey]}
                </option>
              ))}
            </select>
            {fieldError && <p className="mt-1 text-xs text-red-600">{fieldError}</p>}
          </div>
        );
      })}
      </div>
    </div>
  );
}
