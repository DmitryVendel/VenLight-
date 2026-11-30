import React, {useEffect, useState} from 'react';
import {
  Briefcase,
  Building2,
  Check,
  Home,
  MapPin,
  Search,
  Trash2,
  Users,
  X,
  Zap,
} from 'lucide-react';
import type {DpemAddressEntry, SavedLocation, SourceId} from '../types/schedule';
import {SUBQUEUES} from '../utils/scheduleMath';

interface LocationPickerModalProps {
  isOpen: boolean;
  editingLocation: SavedLocation | null;
  canDelete: boolean;
  onClose: () => void;
  onSave: (loc: SavedLocation) => void;
  onDelete?: (id: string) => void;
}

interface MkFilia {
  idfilial: number;
  fullname: string;
}
interface MkNs {
  idnaspunkt: number;
  naznaspunkt: string;
}
interface MkStreet {
  idstreet: number;
  nazstreet: string;
}
interface MkDom {
  iddom: number;
  nazdom: string;
}
interface MkOutageResult {
  outage?: {name?: string};
  outageType?: {id?: number; name?: string};
}

const ICONS: Array<{id: SavedLocation['icon']; label: string; Icon: React.FC<{className?: string}>}> = [
  {id: 'home', label: 'Дім', Icon: Home},
  {id: 'work', label: 'Офіс', Icon: Briefcase},
  {id: 'parents', label: 'Батьки', Icon: Users},
  {id: 'dacha', label: 'Дача', Icon: Building2},
  {id: 'zap', label: 'Інше', Icon: Zap},
];

export const LocationPickerModal: React.FC<LocationPickerModalProps> = ({
  isOpen,
  editingLocation,
  canDelete,
  onClose,
  onSave,
  onDelete,
}) => {
  const [label, setLabel] = useState('Дім');
  const [icon, setIcon] = useState<SavedLocation['icon']>('home');
  const [source, setSource] = useState<SourceId>('mk');
  const [queue, setQueue] = useState('6.1');
  const [addressHint, setAddressHint] = useState('');
  const [showAddressSearch, setShowAddressSearch] = useState(false);

  // MK cascading address state
  const [filii, setFilii] = useState<MkFilia[]>([]);
  const [selectedFilia, setSelectedFilia] = useState('');
  const [nsList, setNsList] = useState<MkNs[]>([]);
  const [selectedNs, setSelectedNs] = useState('');
  const [streets, setStreets] = useState<MkStreet[]>([]);
  const [selectedStreet, setSelectedStreet] = useState('');
  const [doms, setDoms] = useState<MkDom[]>([]);
  const [selectedDom, setSelectedDom] = useState('');
  const [mkLookupLoading, setMkLookupLoading] = useState(false);
  const [mkLookupMessage, setMkLookupMessage] = useState('');

  // DPEM search state
  const [dpemQuery, setDpemQuery] = useState('');
  const [dpemResults, setDpemResults] = useState<DpemAddressEntry[]>([]);
  const [dpemLoading, setDpemLoading] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (editingLocation) {
      setLabel(editingLocation.label);
      setIcon(editingLocation.icon);
      setSource(editingLocation.source);
      setQueue(editingLocation.queue);
      setAddressHint(editingLocation.addressHint || '');
    } else {
      setLabel('Нова адреса');
      setIcon('work');
      setSource('mk');
      setQueue('1.1');
      setAddressHint('');
    }
    setShowAddressSearch(false);
    setMkLookupMessage('');
  }, [editingLocation, isOpen]);

  useEffect(() => {
    if (!isOpen || !showAddressSearch || source !== 'mk' || filii.length > 0) return;
    setMkLookupLoading(true);
    fetch('/api/mk/addr/filii')
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data)) {
          setFilii(data);
        } else {
          setMkLookupMessage(
            'Довідник адрес off.energy.mk.ua тимчасово обмежено захистом. Оберіть чергу нижче або перевірте на сайті off.energy.mk.ua.',
          );
        }
      })
      .catch(() => {
        setMkLookupMessage('Не вдалося завантажити довідник адрес. Оберіть чергу вручну нижче.');
      })
      .finally(() => setMkLookupLoading(false));
  }, [filii.length, isOpen, showAddressSearch, source]);

  useEffect(() => {
    if (!isOpen || !showAddressSearch || source !== 'dpem') return;
    const timer = setTimeout(() => {
      setDpemLoading(true);
      fetch(`/api/dpem/search?q=${encodeURIComponent(dpemQuery)}`)
        .then((r) => r.json())
        .then((data) => {
          if (Array.isArray(data)) setDpemResults(data);
        })
        .catch(() => {})
        .finally(() => setDpemLoading(false));
    }, 220);
    return () => clearTimeout(timer);
  }, [dpemQuery, isOpen, showAddressSearch, source]);

  if (!isOpen) return null;

  const handleFiliaChange = async (val: string) => {
    setSelectedFilia(val);
    setSelectedNs('');
    setSelectedStreet('');
    setSelectedDom('');
    setNsList([]);
    setStreets([]);
    setDoms([]);
    setMkLookupMessage('');
    if (!val) return;
    setMkLookupLoading(true);
    try {
      const r = await fetch(`/api/mk/addr/filii/${encodeURIComponent(val)}/ns`);
      const data = await r.json();
      if (Array.isArray(data)) setNsList(data);
    } finally {
      setMkLookupLoading(false);
    }
  };

  const handleNsChange = async (val: string) => {
    setSelectedNs(val);
    setSelectedStreet('');
    setSelectedDom('');
    setStreets([]);
    setDoms([]);
    setMkLookupMessage('');
    if (!val) return;
    setMkLookupLoading(true);
    try {
      const r = await fetch(`/api/mk/addr/ns/${encodeURIComponent(val)}/street`);
      const data = await r.json();
      if (Array.isArray(data)) setStreets(data);
    } finally {
      setMkLookupLoading(false);
    }
  };

  const handleStreetChange = async (val: string) => {
    setSelectedStreet(val);
    setSelectedDom('');
    setDoms([]);
    setMkLookupMessage('');
    if (!val) return;
    setMkLookupLoading(true);
    try {
      const r = await fetch(`/api/mk/addr/street/${encodeURIComponent(val)}/dom`);
      const data = await r.json();
      if (Array.isArray(data)) setDoms(data);
    } finally {
      setMkLookupLoading(false);
    }
  };

  const handleDomChange = async (val: string) => {
    setSelectedDom(val);
    setMkLookupMessage('');
    if (!val) return;
    setMkLookupLoading(true);
    try {
      const r = await fetch(`/api/mk/addr/dom/${encodeURIComponent(val)}/queue`);
      const data = (await r.json()) as MkOutageResult[];
      const gpv = Array.isArray(data)
        ? data.find((item) => item.outageType?.id === 3 || item.outageType?.name?.includes('ГПВ'))
        : undefined;
      if (gpv?.outage?.name) {
        const foundQueue = gpv.outage.name.trim();
        setQueue(foundQueue);
        const stName = streets.find((s) => String(s.idstreet) === selectedStreet)?.nazstreet || '';
        const dmName = doms.find((d) => String(d.iddom) === val)?.nazdom || '';
        const nsName = nsList.find((n) => String(n.idnaspunkt) === selectedNs)?.naznaspunkt || '';
        const fullAddr = [nsName, stName, dmName].filter(Boolean).join(', ');
        setAddressHint(fullAddr);
        setMkLookupMessage(`Знайдено чергу ГПВ ${foundQueue} (${fullAddr})`);
      } else {
        setMkLookupMessage('Адресу не знайдено у графіках ГПВ');
      }
    } catch {
      setMkLookupMessage('Не вдалося отримати чергу за адресою');
    } finally {
      setMkLookupLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanLabel = label.trim() || `Черга ${queue}`;
    onSave({
      id: editingLocation?.id || `loc-${Date.now()}`,
      label: cleanLabel,
      icon,
      source,
      queue,
      addressHint: addressHint.trim() || undefined,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Налаштування локації та черги"
    >
      <div className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[#1E1914] border border-white/10 p-5 sm:p-6 shadow-2xl">
        <div className="w-10 h-1.5 bg-white/15 rounded-full mx-auto mb-4 sm:hidden" />

        <div className="flex items-center justify-between mb-5">
          <h2 className="text-xl font-bold text-[#F4EFE6]">
            {editingLocation ? 'Редагувати локацію' : 'Додати локацію та чергу'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] rounded-full bg-[#2B241D] hover:bg-[#383027] flex items-center justify-center text-[#CEC6BA] cursor-pointer"
            aria-label="Закрити"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Location Name & Icon */}
          <div className="space-y-2.5">
            <label className="block text-xs font-semibold text-[#A89F91]">Назва локації</label>
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Наприклад: Дім, Робота, Батьки"
              maxLength={28}
              className="w-full h-12 px-4 rounded-2xl bg-[#2A231C] border border-white/10 text-[#F4EFE6] text-base focus:outline-none focus:border-[#F7D046]"
            />
            <div className="flex items-center gap-2 pt-1 overflow-x-auto">
              {ICONS.map(({id, label: iconLabel, Icon}) => {
                const active = icon === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setIcon(id)}
                    className={`min-h-[44px] px-3.5 rounded-xl flex items-center gap-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#364A2C] text-[#95BE7E] border border-[#95BE7E]/50'
                        : 'bg-[#2A231C] text-[#B8B0A4] border border-transparent hover:bg-[#332B23]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {iconLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Source / Operator Selection */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-[#A89F91]">
              Оператор / Джерело даних
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setSource('mk')}
                className={`min-h-[54px] px-4 py-2.5 rounded-2xl text-left border transition-colors cursor-pointer ${
                  source === 'mk'
                    ? 'bg-[#2B251B] border-[#F7D046] text-[#F4EFE6]'
                    : 'bg-[#262019] border-white/5 text-[#A89F91] hover:bg-[#2E271F]'
                }`}
              >
                <div className="text-sm font-bold">Миколаївобленерго</div>
                <div className="text-[11px] opacity-80">off.energy.mk.ua · Область</div>
              </button>
              <button
                type="button"
                onClick={() => setSource('dpem')}
                className={`min-h-[54px] px-4 py-2.5 rounded-2xl text-left border transition-colors cursor-pointer ${
                  source === 'dpem'
                    ? 'bg-[#2B251B] border-[#F7D046] text-[#F4EFE6]'
                    : 'bg-[#262019] border-white/5 text-[#A89F91] hover:bg-[#2E271F]'
                }`}
              >
                <div className="text-sm font-bold">ДПЕМ «Атомсервіс»</div>
                <div className="text-[11px] opacity-80">info.dpem.mk.ua · Південноукраїнськ</div>
              </button>
            </div>
          </div>

          {/* Address Lookup Toggle */}
          <div className="rounded-2xl bg-[#262019] border border-white/5 p-3.5">
            <button
              type="button"
              onClick={() => setShowAddressSearch((s) => !s)}
              className="w-full min-h-[44px] flex items-center justify-between text-sm font-semibold text-[#F7D046] cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <MapPin className="w-4 h-4" />
                Знайти свою чергу за адресою
              </span>
              <span className="text-xs text-[#A89F91]">
                {showAddressSearch ? 'Згорнути' : 'Відкрити пошук'}
              </span>
            </button>

            {showAddressSearch && source === 'mk' && (
              <div className="mt-3 space-y-2.5 pt-3 border-t border-white/10">
                <select
                  value={selectedFilia}
                  onChange={(e) => void handleFiliaChange(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl bg-[#1A1612] border border-white/10 text-sm text-[#F4EFE6]"
                >
                  <option value="">1. Оберіть дільницю / РЕМ</option>
                  {filii.map((f) => (
                    <option key={f.idfilial} value={f.idfilial}>
                      {f.fullname}
                    </option>
                  ))}
                </select>

                {nsList.length > 0 && (
                  <select
                    value={selectedNs}
                    onChange={(e) => void handleNsChange(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl bg-[#1A1612] border border-white/10 text-sm text-[#F4EFE6]"
                  >
                    <option value="">2. Оберіть населений пункт</option>
                    {nsList.map((n) => (
                      <option key={n.idnaspunkt} value={n.idnaspunkt}>
                        {n.naznaspunkt}
                      </option>
                    ))}
                  </select>
                )}

                {streets.length > 0 && (
                  <select
                    value={selectedStreet}
                    onChange={(e) => void handleStreetChange(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl bg-[#1A1612] border border-white/10 text-sm text-[#F4EFE6]"
                  >
                    <option value="">3. Оберіть вулицю</option>
                    {streets.map((s) => (
                      <option key={s.idstreet} value={s.idstreet}>
                        {s.nazstreet}
                      </option>
                    ))}
                  </select>
                )}

                {doms.length > 0 && (
                  <select
                    value={selectedDom}
                    onChange={(e) => void handleDomChange(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl bg-[#1A1612] border border-white/10 text-sm text-[#F4EFE6]"
                  >
                    <option value="">4. Оберіть номер будинку</option>
                    {doms.map((d) => (
                      <option key={d.iddom} value={d.iddom}>
                        {d.nazdom}
                      </option>
                    ))}
                  </select>
                )}

                {mkLookupLoading && (
                  <p className="text-xs text-[#A89F91]">Завантаження довідника off.energy.mk.ua...</p>
                )}
                {mkLookupMessage && (
                  <p className="text-xs font-semibold text-[#95BE7E]">{mkLookupMessage}</p>
                )}
              </div>
            )}

            {showAddressSearch && source === 'dpem' && (
              <div className="mt-3 space-y-2.5 pt-3 border-t border-white/10">
                <div className="relative">
                  <Search className="w-4 h-4 text-[#A89F91] absolute left-3.5 top-3.5" />
                  <input
                    type="text"
                    value={dpemQuery}
                    onChange={(e) => setDpemQuery(e.target.value)}
                    placeholder="Вулиця або будинок (напр. Європейська 12)..."
                    className="w-full h-11 pl-10 pr-3 rounded-xl bg-[#1A1612] border border-white/10 text-sm text-[#F4EFE6] focus:outline-none focus:border-[#F7D046]"
                  />
                </div>
                {dpemLoading && (
                  <p className="text-xs text-[#A89F91]">Пошук у базі ДПЕМ...</p>
                )}
                <div className="max-h-44 overflow-y-auto space-y-1.5">
                  {dpemResults.map((entry, idx) => (
                    <button
                      key={`${entry.queue}-${idx}`}
                      type="button"
                      onClick={() => {
                        setQueue(entry.queue);
                        setAddressHint(entry.substation);
                      }}
                      className="w-full text-left p-2.5 rounded-xl bg-[#1A1612] hover:bg-[#2F271F] border border-white/5 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#F7D046]">
                          Черга {entry.queue} · {entry.substation}
                        </span>
                        <span className="text-[11px] text-[#95BE7E]">Обрати</span>
                      </div>
                      <p className="text-xs text-[#B8B0A4] line-clamp-2 mt-1">{entry.streets}</p>
                    </button>
                  ))}
                  {!dpemLoading && dpemResults.length === 0 && (
                    <p className="text-xs text-[#A89F91]">Нічого не знайдено за вашим запитом.</p>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* 12 Subqueues Grid */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#A89F91]">Оберіть чергу / підчергу</span>
              {addressHint && (
                <span className="text-xs text-[#95BE7E] truncate max-w-[220px]">{addressHint}</span>
              )}
            </div>
            <div className="grid grid-cols-4 gap-2">
              {SUBQUEUES.map((q) => {
                const selected = queue === q;
                return (
                  <button
                    key={q}
                    type="button"
                    onClick={() => setQueue(q)}
                    className={`min-h-[46px] rounded-2xl text-sm font-bold font-tabular flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      selected
                        ? 'bg-[#F7D046] text-[#16130F] shadow-sm'
                        : 'bg-[#2A231C] text-[#F4EFE6] hover:bg-[#352C23]'
                    }`}
                  >
                    {selected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                    {q}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-3 pt-2">
            {editingLocation && canDelete && onDelete && (
              <button
                type="button"
                onClick={() => onDelete(editingLocation.id)}
                className="min-h-[48px] px-4 rounded-2xl bg-[#4B2F27] hover:bg-[#5E3A30] text-[#E69A84] font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                Видалити
              </button>
            )}
            <button
              type="submit"
              className="flex-1 min-h-[48px] rounded-2xl bg-[#F7D046] hover:bg-[#FCE068] text-[#16130F] font-bold text-sm flex items-center justify-center cursor-pointer transition-colors"
            >
              Зберегти чергу {queue}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
