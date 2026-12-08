import React, { useState, useEffect, useRef, useMemo } from 'react';
import api from '../../services/api';
import {
  Search,
  X,
  Loader2,
  Building2,
  User,
  Phone,
  Mail,
  MapPin,
  Eye,
  ArrowRight,
  FileText,
} from 'lucide-react';

export interface ClientSuggestion {
  id: string;
  clientId: string;
  companyName: string;
  contactPerson: string;
  phone: string;
  whatsappNumber?: string | null;
  email: string;
  gstin?: string | null;
  city?: string | null;
  state?: string | null;
  status?: string;
}

type MatchGroupKey = 'COMPANY' | 'CONTACT' | 'PHONE' | 'EMAIL';

interface GroupedSuggestion {
  client: ClientSuggestion;
  group: MatchGroupKey;
}

interface ClientSearchBarProps {
  value: string;
  onChange: (value: string) => void;
  onSubmitSearch: (query: string) => void;
  onSelectClient: (client: ClientSuggestion) => void;
  onOpenClient?: (client: ClientSuggestion) => void;
  onClear: () => void;
}

const GROUP_META: Record<MatchGroupKey, { label: string; icon: React.ComponentType<{ className?: string }> }> = {
  COMPANY: { label: 'Companies & Accounts', icon: Building2 },
  CONTACT: { label: 'Contact Persons', icon: User },
  PHONE: { label: 'Phone / WhatsApp', icon: Phone },
  EMAIL: { label: 'Email Matches', icon: Mail },
};

const GROUP_ORDER: MatchGroupKey[] = ['COMPANY', 'CONTACT', 'PHONE', 'EMAIL'];

/**
 * Highlights case-insensitive text matches (and digit runs for normalized phone queries).
 */
const HighlightText: React.FC<{ text?: string | null; query: string }> = ({ text, query }) => {
  if (!text) return null;
  const q = query.trim();
  if (!q) return <>{text}</>;

  // Escape regex special chars
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(${escaped})`, 'ig');
  const parts = text.split(regex);

  if (parts.length > 1) {
    return (
      <>
        {parts.map((part, i) =>
          part.toLowerCase() === q.toLowerCase() ? (
            <mark
              key={i}
              className="bg-brand-100 text-brand-900 font-bold rounded px-0.5"
            >
              {part}
            </mark>
          ) : (
            <React.Fragment key={i}>{part}</React.Fragment>
          )
        )}
      </>
    );
  }

  // Fallback digit-normalized highlight for phone queries like "9822023411" matching "+91 98220 23411"
  const digits = q.replace(/[^\d]/g, '');
  if (digits.length >= 2 && /^[\d\s+\-()]+$/.test(q)) {
    const localDigits = digits.startsWith('91') && digits.length > 2 ? digits.slice(2) : digits;
    if (localDigits.length >= 2 && text.replace(/[^\d]/g, '').includes(localDigits)) {
      return (
        <mark className="bg-brand-100 text-brand-900 font-bold rounded px-0.5">
          {text}
        </mark>
      );
    }
  }

  return <>{text}</>;
};

export const ClientSearchBar: React.FC<ClientSearchBarProps> = ({
  value,
  onChange,
  onSubmitSearch,
  onSelectClient,
  onOpenClient,
  onClear,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<ClientSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const itemRefs = useRef<(HTMLDivElement | null)[]>([]);
  const skipNextFetchRef = useRef(false);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        setActiveIndex(-1);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Debounced live autocomplete fetch (min 2 chars, 300ms debounce)
  useEffect(() => {
    if (skipNextFetchRef.current) {
      skipNextFetchRef.current = false;
      return;
    }

    const trimmed = value.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      setHasSearched(false);
      setLoading(false);
      setIsOpen(false);
      setActiveIndex(-1);
      return;
    }

    setLoading(true);
    setIsOpen(true);

    const timer = setTimeout(async () => {
      try {
        const res = await api.get('/clients', {
          params: {
            search: trimmed,
            limit: 8,
            mode: 'autocomplete',
          },
        });
        setSuggestions(res.data?.data || []);
        setHasSearched(true);
        setActiveIndex(-1);
      } catch (err) {
        console.error('Client autocomplete failed:', err);
        setSuggestions([]);
        setHasSearched(true);
      } finally {
        setLoading(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [value]);

  // Group suggestions by Company, Contact, Phone, Email while preserving ordered flat list for keyboard nav
  const { groupedSections, flatList } = useMemo(() => {
    const q = value.trim().toLowerCase();
    const digits = q.replace(/[^\d]/g, '');
    const localDigits = digits.startsWith('91') && digits.length > 2 ? digits.slice(2) : digits;

    const buckets: Record<MatchGroupKey, GroupedSuggestion[]> = {
      COMPANY: [],
      CONTACT: [],
      PHONE: [],
      EMAIL: [],
    };

    for (const client of suggestions) {
      const matchCompanyOrIdOrGstin =
        client.companyName?.toLowerCase().includes(q) ||
        client.clientId?.toLowerCase().includes(q) ||
        client.gstin?.toLowerCase().includes(q) ||
        client.city?.toLowerCase().includes(q);

      const matchContact = client.contactPerson?.toLowerCase().includes(q);

      const phoneClean = (client.phone || '').replace(/[^\d]/g, '');
      const waClean = (client.whatsappNumber || '').replace(/[^\d]/g, '');
      const matchPhone =
        client.phone?.toLowerCase().includes(q) ||
        client.whatsappNumber?.toLowerCase().includes(q) ||
        (localDigits.length >= 2 && (phoneClean.includes(localDigits) || waClean.includes(localDigits)));

      const matchEmail = client.email?.toLowerCase().includes(q);

      let group: MatchGroupKey = 'COMPANY';
      if (matchCompanyOrIdOrGstin) {
        group = 'COMPANY';
      } else if (matchContact) {
        group = 'CONTACT';
      } else if (matchPhone) {
        group = 'PHONE';
      } else if (matchEmail) {
        group = 'EMAIL';
      }

      buckets[group].push({ client, group });
    }

    const orderedSections = GROUP_ORDER
      .filter((key) => buckets[key].length > 0)
      .map((key) => ({
        key,
        meta: GROUP_META[key],
        items: buckets[key],
      }));

    const flat: GroupedSuggestion[] = orderedSections.flatMap((sec) => sec.items);

    return { groupedSections: orderedSections, flatList: flat };
  }, [suggestions, value]);

  // Scroll highlighted option into view
  useEffect(() => {
    if (activeIndex >= 0 && itemRefs.current[activeIndex]) {
      itemRefs.current[activeIndex]?.scrollIntoView({ block: 'nearest' });
    }
  }, [activeIndex]);

  const handleSelectSuggestion = (client: ClientSuggestion) => {
    skipNextFetchRef.current = true;
    setIsOpen(false);
    setActiveIndex(-1);
    onSelectClient(client);
  };

  const handleClearClick = () => {
    skipNextFetchRef.current = true;
    setSuggestions([]);
    setHasSearched(false);
    setIsOpen(false);
    setActiveIndex(-1);
    onClear();
    inputRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setIsOpen(false);
      setActiveIndex(-1);
      return;
    }

    if (e.key === 'ArrowDown') {
      if (!isOpen && suggestions.length > 0) {
        setIsOpen(true);
        setActiveIndex(0);
        e.preventDefault();
        return;
      }
      if (flatList.length > 0) {
        e.preventDefault();
        setActiveIndex((prev) => (prev + 1) % flatList.length);
      }
      return;
    }

    if (e.key === 'ArrowUp') {
      if (isOpen && flatList.length > 0) {
        e.preventDefault();
        setActiveIndex((prev) => (prev <= 0 ? flatList.length - 1 : prev - 1));
      }
      return;
    }

    if (e.key === 'Enter') {
      if (isOpen && activeIndex >= 0 && flatList[activeIndex]) {
        e.preventDefault();
        handleSelectSuggestion(flatList[activeIndex].client);
        return;
      }
      // Otherwise let form submit display all matching records
      setIsOpen(false);
      setActiveIndex(-1);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setIsOpen(false);
    setActiveIndex(-1);
    onSubmitSearch(value);
  };

  let runningFlatIdx = -1;

  return (
    <div ref={containerRef} className="relative w-full">
      <form
        onSubmit={handleFormSubmit}
        autoComplete="off"
        role="search"
        className="relative"
      >
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />

        <input
          ref={inputRef}
          id="crm-client-directory-search"
          name="crm_client_directory_lookup"
          type="search"
          autoComplete="off"
          spellCheck={false}
          aria-autocomplete="list"
          aria-expanded={isOpen}
          aria-controls="client-search-suggestions"
          data-lpignore="true"
          data-1p-ignore="true"
          data-form-type="other"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => {
            if (value.trim().length >= 2 && (suggestions.length > 0 || hasSearched)) {
              setIsOpen(true);
            }
          }}
          onKeyDown={handleKeyDown}
          placeholder="Search by company, client ID, contact person, phone, email, GSTIN..."
          className="w-full pl-9 pr-16 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 focus:bg-white transition [&::-webkit-search-cancel-button]:appearance-none"
        />

        {/* Right Controls: Loading Spinner + Clear Button */}
        <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
          {loading && <Loader2 className="w-3.5 h-3.5 text-brand-600 animate-spin" />}
          {value && (
            <button
              type="button"
              onClick={handleClearClick}
              title="Clear search"
              aria-label="Clear search"
              className="p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 rounded-full transition"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </form>

      {/* Autocomplete Suggestions Dropdown */}
      {isOpen && value.trim().length >= 2 && (
        <div
          id="client-search-suggestions"
          role="listbox"
          className="absolute left-0 right-0 top-full mt-1.5 bg-white rounded-xl border border-slate-200 shadow-xl z-50 overflow-hidden animate-fadeIn"
        >
          {loading && suggestions.length === 0 ? (
            <div className="py-6 px-4 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 text-brand-600 animate-spin" />
              <span>Searching authorized client accounts...</span>
            </div>
          ) : flatList.length === 0 && hasSearched ? (
            <div className="py-7 px-4 text-center">
              <p className="text-xs font-bold text-slate-700">No matching clients found</p>
              <p className="text-[11px] text-slate-400 mt-1">
                Try searching by Company Name, Client ID, Contact Person, Phone (+91 optional), Email, GSTIN, or City.
              </p>
            </div>
          ) : (
            <>
              <div className="max-h-96 overflow-y-auto divide-y divide-slate-100">
                {groupedSections.map((section) => {
                  const GroupIcon = section.meta.icon;
                  return (
                    <div key={section.key}>
                      {/* Group Header */}
                      <div className="px-3 py-1.5 bg-slate-50/90 border-b border-slate-100 flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                        <span className="flex items-center gap-1.5">
                          <GroupIcon className="w-3 h-3 text-brand-600" />
                          <span>{section.meta.label}</span>
                        </span>
                        <span>{section.items.length}</span>
                      </div>

                      {/* Group Suggestions */}
                      <div>
                        {section.items.map(({ client }) => {
                          runningFlatIdx += 1;
                          const currentIndex = runningFlatIdx;
                          const isHighlighted = activeIndex === currentIndex;

                          return (
                            <div
                              key={client.id}
                              ref={(el) => {
                                itemRefs.current[currentIndex] = el;
                              }}
                              role="option"
                              aria-selected={isHighlighted}
                              onClick={() => handleSelectSuggestion(client)}
                              onMouseEnter={() => setActiveIndex(currentIndex)}
                              className={`px-3.5 py-2.5 cursor-pointer transition flex items-center justify-between gap-3 ${
                                isHighlighted
                                  ? 'bg-brand-50/90 border-l-2 border-brand-600'
                                  : 'hover:bg-slate-50 border-l-2 border-transparent'
                              }`}
                            >
                              <div className="min-w-0 flex-1 space-y-1">
                                {/* Top Line: Company Name & Client ID */}
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-bold text-xs text-slate-900 truncate">
                                    <HighlightText text={client.companyName} query={value} />
                                  </span>
                                  <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-brand-50 text-brand-700 border border-brand-200 shrink-0">
                                    <HighlightText text={client.clientId} query={value} />
                                  </span>
                                  {client.gstin && (
                                    <span className="font-mono text-[10px] text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200 shrink-0 flex items-center gap-1">
                                      <FileText className="w-2.5 h-2.5 text-slate-400" />
                                      <HighlightText text={client.gstin} query={value} />
                                    </span>
                                  )}
                                </div>

                                {/* Bottom Line: Contact, Phone/WhatsApp, Email, City */}
                                <div className="flex items-center flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-slate-500">
                                  <span className="inline-flex items-center gap-1 truncate">
                                    <User className="w-3 h-3 text-slate-400 shrink-0" />
                                    <HighlightText text={client.contactPerson} query={value} />
                                  </span>

                                  <span className="inline-flex items-center gap-1 font-mono shrink-0">
                                    <Phone className="w-3 h-3 text-emerald-600 shrink-0" />
                                    <HighlightText text={client.phone} query={value} />
                                  </span>

                                  {client.whatsappNumber && client.whatsappNumber !== client.phone && (
                                    <span className="inline-flex items-center gap-1 font-mono shrink-0 text-emerald-700">
                                      <span>WA:</span>
                                      <HighlightText text={client.whatsappNumber} query={value} />
                                    </span>
                                  )}

                                  {client.email && (
                                    <span className="inline-flex items-center gap-1 truncate">
                                      <Mail className="w-3 h-3 text-slate-400 shrink-0" />
                                      <HighlightText text={client.email} query={value} />
                                    </span>
                                  )}

                                  {client.city && (
                                    <span className="inline-flex items-center gap-1 shrink-0">
                                      <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                                      <HighlightText text={client.city} query={value} />
                                    </span>
                                  )}
                                </div>
                              </div>

                              {/* Quick Actions */}
                              <div className="flex items-center gap-1.5 shrink-0">
                                {onOpenClient && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setIsOpen(false);
                                      onOpenClient(client);
                                    }}
                                    title="Open full client profile"
                                    className="px-2 py-1 text-[10px] font-bold text-brand-700 bg-white hover:bg-brand-50 border border-brand-200 rounded-lg flex items-center gap-1 shadow-2xs transition"
                                  >
                                    <Eye className="w-3 h-3" />
                                    <span>View</span>
                                  </button>
                                )}
                                <ArrowRight className={`w-3.5 h-3.5 ${isHighlighted ? 'text-brand-600' : 'text-slate-300'}`} />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Footer hint */}
              <div className="px-3.5 py-2 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-500">
                <span>
                  Showing top {flatList.length} match{flatList.length === 1 ? '' : 'es'} · Use ↑↓ &amp; Enter to select
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    onSubmitSearch(value);
                  }}
                  className="font-bold text-brand-600 hover:text-brand-800 hover:underline"
                >
                  Press Enter to view all results
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
