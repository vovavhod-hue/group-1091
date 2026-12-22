import React, { useMemo, useState } from 'react';
import {
  ExternalLink,
  FileText,
  FolderOpen,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { MATERIAL_CATEGORY_META, SUBJECT_COLORS } from '../config/groups';
import { useApp } from '../context/AppContext';
import { formatDateShort, safeExternalUrl } from '../lib/utils';
import { MaterialCategory } from '../types';
import {
  Badge,
  btnPrimary,
  btnSecondary,
  Card,
  EmptyState,
  inputClass,
  Modal,
  SectionHeader,
} from '../components/ui';

export function MaterialsPage() {
  const { data, canManage, currentUser, addMaterial, deleteMaterial } = useApp();
  const [search, setSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | MaterialCategory>('all');
  const [modalOpen, setModalOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [subjectId, setSubjectId] = useState(data.subjects[0]?.id ?? '');
  const [category, setCategory] = useState<MaterialCategory>('notes');
  const [description, setDescription] = useState('');
  const [url, setUrl] = useState('');
  const [formatLabel, setFormatLabel] = useState('PDF');

  const subjectMap = useMemo(
    () => Object.fromEntries(data.subjects.map((s) => [s.id, s])),
    [data.subjects]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.materials.filter((m) => {
      if (subjectFilter !== 'all' && m.subjectId !== subjectFilter) return false;
      if (categoryFilter !== 'all' && m.category !== categoryFilter) return false;
      if (q) {
        const subName = subjectMap[m.subjectId]?.name.toLowerCase() ?? '';
        const match =
          m.title.toLowerCase().includes(q) ||
          m.description.toLowerCase().includes(q) ||
          subName.includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [data.materials, search, subjectFilter, categoryFilter, subjectMap]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !url.trim() || !subjectId) return;
    addMaterial({
      subjectId,
      title: title.trim(),
      category,
      description: description.trim(),
      url: url.trim(),
      formatLabel: formatLabel.trim() || 'LINK',
    });
    setTitle('');
    setDescription('');
    setUrl('');
    setModalOpen(false);
  };

  return (
    <div className="animate-fade-in space-y-5">
      <SectionHeader
        title="База материалов"
        subtitle="Конспекты, методички, билеты к экзаменам и шаблоны отчётов"
        actions={
          <button type="button" onClick={() => setModalOpen(true)} className={btnPrimary}>
            <Plus className="h-4 w-4" />
            Добавить материал
          </button>
        }
      />

      {/* Search + filters */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div className="relative sm:col-span-2 lg:col-span-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#737373]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Поиск"
            className={`${inputClass} pl-10`}
          />
        </div>
        <select
          value={subjectFilter}
          onChange={(e) => setSubjectFilter(e.target.value)}
          className={inputClass}
        >
          <option value="all">Все предметы</option>
          {data.subjects.map((sub) => (
            <option key={sub.id} value={sub.id}>
              {sub.name}
            </option>
          ))}
        </select>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value as 'all' | MaterialCategory)}
          className={inputClass}
        >
          <option value="all">Все категории</option>
          {(Object.keys(MATERIAL_CATEGORY_META) as MaterialCategory[]).map((cat) => (
            <option key={cat} value={cat}>
              {MATERIAL_CATEGORY_META[cat].label}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<FolderOpen className="h-6 w-6" />}
          title="Материалы не найдены"
          description="Попробуйте изменить фильтр или добавьте ссылку на полезный конспект."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((mat) => {
            const sub = subjectMap[mat.subjectId];
            const catMeta = MATERIAL_CATEGORY_META[mat.category];
            const colors = SUBJECT_COLORS[catMeta.color] ?? SUBJECT_COLORS.indigo;
            const safeUrl = safeExternalUrl(mat.url);
            const canDelete =
              canManage || mat.addedById === currentUser?.id || mat.addedBy === currentUser?.name;

            return (
              <Card key={mat.id} className="flex flex-col justify-between p-4">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div
                      className={`flex h-10 w-10 items-center justify-center rounded-xl ${colors.bg} ${colors.text}`}
                    >
                      <FileText className="h-5 w-5" />
                    </div>
                    <Badge className="border-[#171717]/10 bg-[#f4f4f5] font-mono text-[10px] font-medium text-[#525252] dark:border-[#ededed]/12 dark:bg-[#232325] dark:text-[#a1a1a6]">
                      {mat.formatLabel}
                    </Badge>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-[#2563eb] dark:text-[#60a5fa]">
                      {sub?.shortName ?? 'Предмет'}
                    </span>
                    <span className="text-[#a1a1a6] dark:text-[#525252]">·</span>
                    <span className="text-[11px] text-[#6b6b70] dark:text-[#737373]">
                      {catMeta.label}
                    </span>
                  </div>

                  <h3 className="mt-1.5 break-words text-sm font-medium text-[#171717] dark:text-[#ededed]">
                    {mat.title}
                  </h3>
                  {mat.description && (
                    <p className="mt-1 break-words text-xs leading-relaxed text-[#6b6b70] dark:text-[#737373]">
                      {mat.description}
                    </p>
                  )}
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#171717]/8 pt-3 dark:border-[#ededed]/8">
                  <div className="min-w-0 truncate text-[11px] text-[#737373]">
                    {mat.addedBy} · {formatDateShort(mat.addedAt)}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {safeUrl && (
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg bg-[#2563eb]/8 px-2.5 py-1.5 text-xs font-semibold text-[#1d4ed8] transition hover:bg-[#2563eb]/10 dark:bg-[#60a5fa]/12 dark:text-[#93c5fd]"
                      >
                        Открыть
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => deleteMaterial(mat.id)}
                        className="rounded-lg p-1.5 text-[#737373] transition hover:bg-rose-50 hover:text-rose-600 cursor-pointer dark:hover:bg-rose-950/50"
                        aria-label="Удалить материал"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Add material modal */}
      <Modal
        open={modalOpen}
        title="Добавить учебный материал"
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#525252] dark:text-[#a1a1a6]">
              Название
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Конспект лекций 1–6"
              className={inputClass}
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#525252] dark:text-[#a1a1a6]">
                Предмет
              </label>
              <select
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
                className={inputClass}
              >
                {data.subjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#525252] dark:text-[#a1a1a6]">
                Категория
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as MaterialCategory)}
                className={inputClass}
              >
                {(Object.keys(MATERIAL_CATEGORY_META) as MaterialCategory[]).map((cat) => (
                  <option key={cat} value={cat}>
                    {MATERIAL_CATEGORY_META[cat].label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-[#525252] dark:text-[#a1a1a6]">
                Ссылка (Диск, GitHub, сайт)
              </label>
              <input
                type="text"
                required
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://..."
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#525252] dark:text-[#a1a1a6]">
                Формат
              </label>
              <input
                type="text"
                value={formatLabel}
                onChange={(e) => setFormatLabel(e.target.value)}
                placeholder="PDF"
                className={inputClass}
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#525252] dark:text-[#a1a1a6]">
              Краткое описание
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Что внутри файла..."
              className={inputClass}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className={btnSecondary}>
              Отмена
            </button>
            <button type="submit" className={btnPrimary}>
              Добавить
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
