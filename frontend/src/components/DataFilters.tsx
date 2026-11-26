interface DataFiltersProps {
  state: string;
  year: string;
  cyclone: string;
  states: string[];
  years: string[];
  cyclones: string[];
  onStateChange: (value: string) => void;
  onYearChange: (value: string) => void;
  onCycloneChange: (value: string) => void;
}

export default function DataFilters({
  state,
  year,
  cyclone,
  states,
  years,
  cyclones,
  onStateChange,
  onYearChange,
  onCycloneChange,
}: DataFiltersProps) {
  return (
    <div className="data-filters" aria-label="Filter records">
      <label>
        State
        <select value={state} onChange={(event) => onStateChange(event.target.value)}>
          <option value="">All states</option>
          {states.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
      </label>
      <label>
        Year
        <select value={year} onChange={(event) => onYearChange(event.target.value)}>
          <option value="">All years</option>
          {years.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
      </label>
      <label>
        Cyclone
        <select
          value={cyclone}
          onChange={(event) => onCycloneChange(event.target.value)}
        >
          <option value="">All cyclones</option>
          {cyclones.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
