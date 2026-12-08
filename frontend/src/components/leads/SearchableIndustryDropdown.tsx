import React, { useState, useEffect, useRef } from 'react';
import { Industry } from '../../types';
import { Search, ChevronDown, Check, X, Building2 } from 'lucide-react';

interface SearchableIndustryDropdownProps {
  industries: Industry[];
  value: string;
  onChange: (industryName: string) => void;
  className?: string;
}

export const SearchableIndustryDropdown: React.FC<SearchableIndustryDropdownProps> = ({
  industries,
  value,
  onChange,
  className = '',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Close dropdown on outside click or Escape key
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // Auto-focus search input when opened; reset search when closed
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 20);
    } else {
      setSearchTerm('');
    }
  }, [isOpen]);

  const trimmedQuery = searchTerm.trim().toLowerCase();
  const filteredIndustries = trimmedQuery
    ? industries.filter((ind) => ind.name.toLowerCase().includes(trimmedQuery))
    : industries;

  const showAllOption =
    !trimmedQuery || 'all industries (all 43+)'.includes(trimmedQuery);

  const handleSelect = (industryName: string) => {
    onChange(industryName);
    setIsOpen(false);
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange('');
    setIsOpen(false);
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {/* Trigger Button (preserves exact existing toolbar control styling) */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        className={`w-full py-2 px-3 text-xs rounded-xl border flex items-center justify-between gap-2 transition text-left ${
          isOpen
            ? 'bg-white border-brand-500 ring-2 ring-brand-500/20 text-slate-900'
            : value
            ? 'bg-brand-50/70 border-brand-300 text-brand-700 font-semibold'
            : 'bg-slate-50 border-slate-200 text-slate-700 font-medium hover:bg-slate-100/80'
        }`}
      >
        <span className="truncate flex-1">
          {value || 'All Industries (All 43+)'}
        </span>

        <span className="flex items-center gap-1 shrink-0">
          {value && (
            <span
              role="button"
              tabIndex={0}
              onClick={handleClear}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  handleClear(e as unknown as React.MouseEvent);
                }
              }}
              title="Clear industry filter"
              aria-label="Clear industry filter"
              className="p-0.5 rounded-full text-brand-600 hover:bg-brand-100 hover:text-brand-800 transition"
            >
              <X className="w-3.5 h-3.5" />
            </span>
          )}
          <ChevronDown
            className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 ${
              isOpen ? 'rotate-180 text-brand-600' : ''
            }`}
          />
        </span>
      </button>

      {/* Searchable Dropdown Popover */}
      {isOpen && (
        <div
          role="listbox"
          className="absolute right-0 left-0 sm:left-auto sm:w-72 mt-1.5 bg-white rounded-xl border border-slate-200 shadow-xl z-50 overflow-hidden animate-fadeIn"
        >
          {/* Sticky Search Input */}
          <div className="p-2 border-b border-slate-100 bg-slate-50/70">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search industry..."
                className="w-full pl-8 pr-7 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 text-slate-800 placeholder-slate-400"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  aria-label="Clear search"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          {/* Scrollable Industry List */}
          <div className="max-h-64 overflow-y-auto py-1 divide-y divide-slate-50">
            {showAllOption && (
              <button
                type="button"
                role="option"
                aria-selected={value === ''}
                onClick={() => handleSelect('')}
                className={`w-full px-3 py-2 text-xs flex items-center justify-between gap-2 transition text-left ${
                  value === ''
                    ? 'bg-brand-50 text-brand-700 font-bold'
                    : 'text-slate-700 hover:bg-slate-50 font-medium'
                }`}
              >
                <span className="flex items-center gap-2 truncate">
                  <Building2 className={`w-3.5 h-3.5 shrink-0 ${value === '' ? 'text-brand-600' : 'text-slate-400'}`} />
                  <span className="truncate">All Industries (All 43+)</span>
                </span>
                {value === '' && <Check className="w-3.5 h-3.5 text-brand-600 shrink-0" />}
              </button>
            )}

            <div className="py-0.5">
              {filteredIndustries.length === 0 ? (
                <div className="py-6 px-3 text-center text-xs text-slate-400">
                  No industry found matching &ldquo;{searchTerm}&rdquo;
                </div>
              ) : (
                filteredIndustries.map((ind) => {
                  const isSelected = value.toLowerCase() === ind.name.toLowerCase();
                  return (
                    <button
                      key={ind.id}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => handleSelect(ind.name)}
                      className={`w-full px-3 py-2 text-xs flex items-center justify-between gap-2 transition text-left ${
                        isSelected
                          ? 'bg-brand-50 text-brand-700 font-bold'
                          : 'text-slate-700 hover:bg-slate-50 font-medium'
                      }`}
                    >
                      <span className="truncate">{ind.name}</span>
                      {isSelected && <Check className="w-3.5 h-3.5 text-brand-600 shrink-0" />}
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Footer with Count & Clear Option */}
          <div className="px-3 py-1.5 border-t border-slate-100 bg-slate-50/80 flex items-center justify-between text-[10px] text-slate-500">
            <span>{industries.length} categories</span>
            {value && (
              <button
                type="button"
                onClick={handleClear}
                className="font-bold text-brand-600 hover:text-brand-800 hover:underline"
              >
                Clear selection
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
