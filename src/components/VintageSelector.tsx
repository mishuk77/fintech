import { useState, useMemo } from 'react';
import { Search, Check } from 'lucide-react';
import { formatMonthYear } from '../utils/dateUtils';

interface VintageSelectorProps {
  vintages: Date[];
  selectedVintages: Set<string>;
  onSelectionChange: (selected: Set<string>) => void;
}

export default function VintageSelector({
  vintages,
  selectedVintages,
  onSelectionChange,
}: VintageSelectorProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [isOpen, setIsOpen] = useState(false);

  const filteredVintages = useMemo(() => {
    if (!searchTerm) return vintages;

    const term = searchTerm.toLowerCase();
    return vintages.filter(v => {
      const formatted = formatMonthYear(v).toLowerCase();
      return formatted.includes(term);
    });
  }, [vintages, searchTerm]);

  const toggleVintage = (vintage: Date) => {
    const key = formatMonthYear(vintage);
    const newSelection = new Set(selectedVintages);

    if (newSelection.has(key)) {
      newSelection.delete(key);
    } else {
      newSelection.add(key);
    }

    onSelectionChange(newSelection);
  };

  const selectAll = () => {
    const allKeys = new Set(vintages.map(v => formatMonthYear(v)));
    onSelectionChange(allKeys);
  };

  const clearAll = () => {
    onSelectionChange(new Set());
  };

  return (
    <div className="vintage-search">
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          border: '1px solid #e2e8f0',
          borderRadius: '0.375rem',
          padding: '0 0.5rem',
          backgroundColor: 'white',
        }}
      >
        <Search size={16} color="#94a3b8" />
        <input
          type="text"
          className="vintage-search-input"
          placeholder="Search vintages..."
          value={searchTerm}
          onChange={e => setSearchTerm(e.target.value)}
          onFocus={() => setIsOpen(true)}
          style={{ border: 'none', outline: 'none' }}
        />
      </div>

      {isOpen && (
        <>
          <div
            style={{
              position: 'fixed',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              zIndex: 50,
            }}
            onClick={() => setIsOpen(false)}
          />

          <div className="vintage-dropdown">
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                padding: '0.5rem 0.75rem',
                borderBottom: '1px solid #e2e8f0',
              }}
            >
              <button
                onClick={selectAll}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#3b82f6',
                  cursor: 'pointer',
                  fontSize: '0.8125rem',
                }}
              >
                Select All
              </button>
              <button
                onClick={clearAll}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#64748b',
                  cursor: 'pointer',
                  fontSize: '0.8125rem',
                }}
              >
                Clear All
              </button>
            </div>

            {filteredVintages.map(vintage => {
              const key = formatMonthYear(vintage);
              const isSelected = selectedVintages.has(key);

              return (
                <div
                  key={key}
                  className="vintage-option"
                  onClick={() => toggleVintage(vintage)}
                >
                  <div className={`checkbox ${isSelected ? 'checked' : ''}`}>
                    {isSelected && <Check size={12} />}
                  </div>
                  <span>{key}</span>
                </div>
              );
            })}

            {filteredVintages.length === 0 && (
              <div style={{ padding: '1rem', textAlign: 'center', color: '#94a3b8' }}>
                No vintages found
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
