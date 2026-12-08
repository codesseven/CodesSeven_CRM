import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Search, Users, Check, X, ChevronDown } from 'lucide-react';
import { StaffOption } from './TaskModals';

interface MultiEmployeeSelectProps {
  staffList: StaffOption[];
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  disabled?: boolean;
}

export const MultiEmployeeSelect: React.FC<MultiEmployeeSelectProps> = ({
  staffList,
  selectedIds,
  onChange,
  disabled = false,
}) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const uniqueSelectedIds = useMemo(() => Array.from(new Set(selectedIds)), [selectedIds]);

  const selectedStaff = useMemo(
    () => staffList.filter((s) => uniqueSelectedIds.includes(s.id)),
    [staffList, uniqueSelectedIds]
  );

  const filteredStaff = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return staffList;
    return staffList.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        (s.employeeId || '').toLowerCase().includes(q) ||
        (s.role || '').toLowerCase().includes(q) ||
        (s.employeeProfile?.designation || '').toLowerCase().includes(q)
    );
  }, [staffList, search]);

  const toggleEmployee = (id: string) => {
    if (uniqueSelectedIds.includes(id)) {
      onChange(uniqueSelectedIds.filter((item) => item !== id));
    } else {
      onChange([...uniqueSelectedIds, id]);
    }
  };

  const handleSelectAll = () => {
    const targetIds = filteredStaff.map((s) => s.id);
    const merged = Array.from(new Set([...uniqueSelectedIds, ...targetIds]));
    onChange(merged);
  };

  const handleClear = () => {
    onChange([]);
  };

  return (
    <div ref={containerRef} className="relative">
      {/* Trigger & Selected Chips Box */}
      <div
        onClick={() => !disabled && setOpen((prev) => !prev)}
        className={`min-h-[38px] w-full px-2.5 py-1.5 border rounded-xl bg-white transition flex items-center justify-between gap-2 cursor-pointer ${
          open ? 'border-brand-500 ring-1 ring-brand-500' : 'border-slate-200 hover:border-slate-300'
        } ${disabled ? 'opacity-60 cursor-not-allowed bg-slate-50' : ''}`}
      >
        <div className="flex flex-wrap items-center gap-1.5 flex-1">
          {selectedStaff.length === 0 ? (
            <span className="text-xs text-slate-400 px-1 flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-slate-400" />
              <span>Select one or more employees...</span>
            </span>
          ) : (
            selectedStaff.map((emp) => (
              <span
                key={emp.id}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-brand-50 text-brand-800 border border-brand-200 text-[11px] font-bold"
                onClick={(e) => e.stopPropagation()}
              >
                <span>{emp.name}</span>
                {emp.employeeId && (
                  <span className="text-[9px] font-mono text-brand-600">({emp.employeeId})</span>
                )}
                {!disabled && (
                  <button
                    type="button"
                    aria-label={`Remove ${emp.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleEmployee(emp.id);
                    }}
                    className="ml-0.5 text-brand-500 hover:text-rose-600 rounded-full"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </span>
            ))
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200">
            {selectedStaff.length} Selected
          </span>
          <ChevronDown
            className={`w-4 h-4 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`}
          />
        </div>
      </div>

      {/* Dropdown Panel */}
      {open && !disabled && (
        <div className="absolute left-0 right-0 mt-1.5 bg-white border border-slate-200 rounded-xl shadow-xl z-50 overflow-hidden">
          {/* Search Bar & Bulk Controls */}
          <div className="p-2 border-b border-slate-100 bg-slate-50/70 space-y-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              <input
                type="text"
                autoFocus
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search employee by name, ID, or role..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-brand-500"
              />
            </div>

            <div className="flex items-center justify-between text-[11px] px-0.5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSelectAll}
                  className="font-bold text-brand-600 hover:text-brand-800"
                >
                  Select All ({filteredStaff.length})
                </button>
                <span className="text-slate-300">|</span>
                <button
                  type="button"
                  onClick={handleClear}
                  className="font-bold text-rose-600 hover:text-rose-800"
                >
                  Clear Selection
                </button>
              </div>
              <span className="text-slate-500 font-semibold">{selectedStaff.length} assigned</span>
            </div>
          </div>

          {/* Scrollable Employee List */}
          <div className="max-h-52 overflow-y-auto divide-y divide-slate-50">
            {filteredStaff.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-400">
                No active employees match "{search}"
              </div>
            ) : (
              filteredStaff.map((emp) => {
                const isSelected = uniqueSelectedIds.includes(emp.id);
                return (
                  <button
                    key={emp.id}
                    type="button"
                    onClick={() => toggleEmployee(emp.id)}
                    className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 text-xs transition ${
                      isSelected ? 'bg-brand-50/70 text-brand-900' : 'hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 transition ${
                          isSelected
                            ? 'bg-brand-600 border-brand-600 text-white'
                            : 'border-slate-300 bg-white'
                        }`}
                      >
                        {isSelected && <Check className="w-3 h-3" />}
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold truncate flex items-center gap-1.5">
                          <span>{emp.name}</span>
                          {emp.employeeId && (
                            <span className="text-[10px] font-mono text-slate-500 bg-slate-100 px-1.5 py-0.2 rounded">
                              {emp.employeeId}
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {emp.employeeProfile?.designation || emp.role?.replace('_', ' ')}
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
