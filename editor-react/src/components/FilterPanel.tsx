/**
 * FilterPanel Component
 * 
 * Filter controls for time range, categories, severity, verification.
 */

import { EVENT_CATEGORIES, type Filters } from '../lib/config';

interface FilterPanelProps {
  filters: Filters;
  onChange: (filters: Filters) => void;
  totalCount: number;
  filteredCount: number;
}

export function FilterPanel({
  filters,
  onChange,
  totalCount,
  filteredCount,
}: FilterPanelProps) {
  const toggleCategory = (cat: string) => {
    const categories = filters.categories.includes(cat)
      ? filters.categories.filter((c) => c !== cat)
      : [...filters.categories, cat];
    onChange({ ...filters, categories });
  };

  const toggleSeverity = (sev: string) => {
    const severity = filters.severity.includes(sev)
      ? filters.severity.filter((s) => s !== sev)
      : [...filters.severity, sev];
    onChange({ ...filters, severity });
  };

  const toggleVerification = (ver: string) => {
    const verification = filters.verification.includes(ver)
      ? filters.verification.filter((v) => v !== ver)
      : [...filters.verification, ver];
    onChange({ ...filters, verification });
  };

  const clearFilters = () => {
    onChange({
      timeRange: 'all',
      categories: [],
      severity: [],
      verification: [],
    });
  };

  const hasActiveFilters =
    filters.timeRange !== 'all' ||
    filters.categories.length > 0 ||
    filters.severity.length > 0 ||
    filters.verification.length > 0;

  return (
    <div className="filter-panel">
      <div className="filter-header">
        <span className="filter-count">
          {filteredCount} / {totalCount} markers
        </span>
        {hasActiveFilters && (
          <button onClick={clearFilters} className="clear-filters">
            Clear
          </button>
        )}
      </div>

      {/* Time Range */}
      <div className="filter-section">
        <label>Time Range</label>
        <div className="filter-buttons">
          {(['all', '24h', '7d', '30d'] as const).map((range) => (
            <button
              key={range}
              className={filters.timeRange === range ? 'active' : ''}
              onClick={() => onChange({ ...filters, timeRange: range })}
            >
              {range === 'all' ? 'All' : range}
            </button>
          ))}
        </div>
      </div>

      {/* Categories */}
      <div className="filter-section">
        <label>Categories</label>
        <div className="filter-chips">
          {Object.entries(EVENT_CATEGORIES).map(([key, cat]) => (
            <button
              key={key}
              className={`chip ${filters.categories.includes(key) ? 'active' : ''}`}
              onClick={() => toggleCategory(key)}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {/* Severity */}
      <div className="filter-section">
        <label>Severity</label>
        <div className="filter-chips">
          {['critical', 'high', 'medium', 'low'].map((sev) => (
            <button
              key={sev}
              className={`chip severity-${sev} ${
                filters.severity.includes(sev) ? 'active' : ''
              }`}
              onClick={() => toggleSeverity(sev)}
            >
              {sev}
            </button>
          ))}
        </div>
      </div>

      {/* Verification */}
      <div className="filter-section">
        <label>Verification</label>
        <div className="filter-chips">
          {['confirmed', 'likely', 'unconfirmed'].map((ver) => (
            <button
              key={ver}
              className={`chip ${filters.verification.includes(ver) ? 'active' : ''}`}
              onClick={() => toggleVerification(ver)}
            >
              {ver}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
