import {
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  BookMarked,
  BookmarkPlus,
  Check,
  CheckCircle2,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import type { ReviewItem } from '../types';
import {
  db,
  addReviewItem,
  deleteReviewItem,
  deleteReviewItems,
  toggleReviewItemReviewed,
} from '../lib/db';
import { CORRECTION_TYPE_META } from '../config/models';
import { classNames, formatDateLabel, toDateKey } from '../lib/utils';
import { useToast } from '../components/Toast';
import { PageHeader } from '../components/PageHeader';
import { EmptyState } from '../components/EmptyState';
import { Spinner } from '../components/Spinner';

type ReviewFilter = 'all' | 'due' | 'reviewed';

const FILTER_LABELS: Record<ReviewFilter, string> = {
  all: '全部',
  due: '待复习',
  reviewed: '已复习',
};

const SWIPE_WIDTH = 88;
const SWIPE_OPEN_AT = 44;

function sourceLabel(source: ReviewItem['source']): string {
  if (source === 'correction') return '纠错';
  if (source === 'manual') return '手动';
  return '选中';
}

export function ReviewPage() {
  const toast = useToast();
  const items = useLiveQuery(() => db.reviewItems.orderBy('createdAt').reverse().toArray(), []) ?? [];
  const [filter, setFilter] = useState<ReviewFilter>('all');
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState('');
  const [adding, setAdding] = useState(false);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [swipeId, setSwipeId] = useState<number | null>(null);
  const [drag, setDrag] = useState<{ id: number; offset: number } | null>(null);
  const dragRef = useRef<{
    id: number;
    startX: number;
    startY: number;
    horizontal: boolean;
  } | null>(null);
  const movedRef = useRef(false);

  const dueCount = items.filter((item) => !item.reviewedAt).length;
  const reviewedCount = items.length - dueCount;

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    return items.filter((item) => {
      if (filter === 'due' && item.reviewedAt) return false;
      if (filter === 'reviewed' && !item.reviewedAt) return false;
      if (!keyword) return true;
      return [item.text, item.reasonZh]
        .filter(Boolean)
        .some((value) => value!.toLowerCase().includes(keyword));
    });
  }, [items, filter, query]);

  const selectableIds = filtered
    .map((item) => item.id)
    .filter((id): id is number => id !== undefined);
  const allVisibleSelected =
    selectableIds.length > 0 && selectableIds.every((id) => selectedIds.has(id));

  const closeSwipe = () => {
    setSwipeId(null);
    setDrag(null);
    dragRef.current = null;
  };

  const exitSelection = () => {
    setSelectionMode(false);
    setSelectedIds(new Set());
  };

  const changeFilter = (value: ReviewFilter) => {
    setFilter(value);
    exitSelection();
    closeSwipe();
  };

  const changeQuery = (value: string) => {
    setQuery(value);
    exitSelection();
    closeSwipe();
  };

  const toggleSelect = (id: number) => {
    setSelectedIds((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelectedIds(new Set());
      return;
    }
    setSelectedIds(new Set(selectableIds));
  };

  const addManual = async () => {
    const text = draft.trim();
    if (!text || adding) return;
    setAdding(true);
    try {
      const result = await addReviewItem({ text, source: 'manual' });
      if (result.duplicate) {
        toast('这条已经在复习本里了', 'info');
      } else {
        setDraft('');
        toast('已加入复习本', 'success');
      }
    } finally {
      setAdding(false);
    }
  };

  const removeOne = async (item: ReviewItem) => {
    if (item.id === undefined) return;
    await deleteReviewItem(item.id);
    setSwipeId(null);
    setSelectedIds((previous) => {
      const next = new Set(previous);
      next.delete(item.id!);
      return next;
    });
    toast('已从复习本删除', 'success');
  };

  const removeSelected = async () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    await deleteReviewItems(ids);
    setSelectedIds(new Set());
    setSelectionMode(false);
    toast(`已删除 ${ids.length} 条`, 'success');
  };

  const toggle = async (item: ReviewItem) => {
    if (item.id === undefined) return;
    await toggleReviewItemReviewed(item.id);
  };

  const startSwipe = (event: ReactPointerEvent<HTMLDivElement>, item: ReviewItem) => {
    if (selectionMode || item.id === undefined) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // 个别浏览器不支持 pointer capture
    }
    movedRef.current = false;
    setSwipeId(null);
    dragRef.current = {
      id: item.id,
      startX: event.clientX,
      startY: event.clientY,
      horizontal: false,
    };
  };

  const moveSwipe = (event: ReactPointerEvent<HTMLDivElement>, item: ReviewItem) => {
    const current = dragRef.current;
    if (!current || current.id !== item.id) return;
    const dx = event.clientX - current.startX;
    const dy = event.clientY - current.startY;

    if (!current.horizontal) {
      if (Math.abs(dx) < 10) return;
      if (Math.abs(dy) > Math.abs(dx)) {
        dragRef.current = null;
        setDrag(null);
        return;
      }
      current.horizontal = true;
      movedRef.current = true;
    }

    if (dx < 0) {
      setDrag({ id: item.id!, offset: Math.max(-SWIPE_WIDTH, dx) });
    }
  };

  const endSwipe = (event: ReactPointerEvent<HTMLDivElement>, item: ReviewItem) => {
    const current = dragRef.current;
    if (!current || current.id !== item.id) return;
    const dx = event.clientX - current.startX;
    dragRef.current = null;
    setDrag(null);
    setSwipeId(current.horizontal && dx < -SWIPE_OPEN_AT ? item.id! : null);
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // ignore
    }
  };

  return (
    <div>
      <PageHeader
        title="复习本"
        subtitle={
          items.length > 0
            ? `${items.length} 条 · 待复习 ${dueCount} · 已复习 ${reviewedCount}`
            : '把想记住的词、短语和句子收进来'
        }
        action={
          items.length > 0 ? (
            <button
              type="button"
              onClick={() => {
                setSelectionMode((value) => !value);
                setSelectedIds(new Set());
                closeSwipe();
              }}
              className="min-h-[34px] rounded-full border border-line bg-surface px-3 text-[11.5px] font-medium text-ink active:bg-surface2"
            >
              {selectionMode ? '取消' : '选择'}
            </button>
          ) : undefined
        }
      />

      <div className="rounded-2xl border border-line bg-surface p-3 shadow-card">
        <div className="flex items-center gap-2">
          <input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                void addManual();
              }
            }}
            maxLength={500}
            placeholder="手动添加单词、短语或句子"
            aria-label="手动添加到复习本"
            className="min-h-[42px] min-w-0 flex-1 rounded-xl border border-line bg-surface2 px-3 text-[13.5px] text-ink placeholder:text-muted focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand-soft"
          />
          <button
            type="button"
            onClick={() => void addManual()}
            disabled={!draft.trim() || adding}
            className="flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-brand px-3.5 text-[12.5px] font-semibold text-white transition active:bg-brand-strong disabled:opacity-50 dark:text-[#1a1830]"
          >
            {adding ? <Spinner className="size-3.5" /> : <BookmarkPlus className="size-3.5" />}
            添加
          </button>
        </div>
        <p className="mt-2 text-[10.5px] leading-4 text-muted">
          在页面任意位置选中文字会浮出「加入复习本」；纠错卡片也可以单独加入。
        </p>
      </div>

      {items.length > 0 && (
        <div className="mt-3 space-y-2.5">
          <div className="flex gap-1 rounded-2xl bg-surface2 p-1">
            {(Object.keys(FILTER_LABELS) as ReviewFilter[]).map((value) => {
              const count =
                value === 'all' ? items.length : value === 'due' ? dueCount : reviewedCount;
              return (
                <button
                  key={value}
                  type="button"
                  onClick={() => changeFilter(value)}
                  className={classNames(
                    'flex min-h-[34px] flex-1 items-center justify-center gap-1 rounded-xl px-2 text-[11.5px] font-medium transition',
                    filter === value
                      ? 'bg-surface text-brand shadow-card'
                      : 'text-muted active:bg-surface/60',
                  )}
                >
                  {FILTER_LABELS[value]}
                  <span className="text-[9.5px] opacity-70">{count}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
              <input
                value={query}
                onChange={(event) => changeQuery(event.target.value)}
                placeholder="搜索复习本"
                aria-label="搜索复习本"
                className="min-h-[42px] w-full rounded-2xl border border-line bg-surface pl-9 pr-3 text-[13px] text-ink placeholder:text-muted focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand-soft"
              />
            </div>
            {selectionMode && (
              <button
                type="button"
                onClick={toggleSelectAll}
                className="shrink-0 rounded-full border border-line bg-surface px-3 py-2 text-[11px] font-medium text-muted active:bg-surface2"
              >
                {allVisibleSelected ? '取消全选' : '全选当前'}
              </button>
            )}
          </div>
        </div>
      )}

      {items.length === 0 ? (
        <div className="mt-4">
          <EmptyState
            icon={BookMarked}
            title="复习本还是空的"
            description="选中页面上的单词、短语或句子，或把 AI 纠错加入复习本。"
          />
        </div>
      ) : filtered.length === 0 ? (
        <div className="mt-4">
          <EmptyState
            icon={Search}
            title="没有匹配的条目"
            description="换一个筛选条件或关键词试试。"
          />
        </div>
      ) : (
        <div className="mt-3 space-y-2.5 pb-20">
          {filtered.map((item) => {
            const meta = item.correctionType ? CORRECTION_TYPE_META[item.correctionType] : null;
            const selected = item.id !== undefined && selectedIds.has(item.id);
            const offset =
              drag && drag.id === item.id
                ? drag.offset
                : swipeId === item.id
                  ? -SWIPE_WIDTH
                  : 0;

            return (
              <article
                key={item.id}
                className="relative overflow-hidden rounded-2xl"
              >
                {!selectionMode && (
                  <button
                    type="button"
                    onClick={() => void removeOne(item)}
                    aria-label="删除这条复习"
                    className="absolute inset-y-0 right-0 z-0 flex w-[88px] flex-col items-center justify-center gap-1 bg-rose-500 text-white active:bg-rose-600"
                  >
                    <Trash2 className="size-4" />
                    <span className="text-[10px] font-medium">删除</span>
                  </button>
                )}

                <div
                  onPointerDown={(event) => startSwipe(event, item)}
                  onPointerMove={(event) => moveSwipe(event, item)}
                  onPointerUp={(event) => endSwipe(event, item)}
                  onPointerCancel={() => {
                    dragRef.current = null;
                    setDrag(null);
                  }}
                  onClick={() => {
                    if (movedRef.current) {
                      movedRef.current = false;
                      return;
                    }
                    if (selectionMode) {
                      if (item.id !== undefined) toggleSelect(item.id);
                    } else if (swipeId === item.id) {
                      setSwipeId(null);
                    }
                  }}
                  style={{
                    transform: `translateX(${offset}px)`,
                    touchAction: selectionMode ? 'auto' : 'pan-y',
                  }}
                  className={classNames(
                    'relative z-10 rounded-2xl border bg-surface px-4 py-3.5 shadow-card',
                    !drag && 'transition-transform duration-200 ease-out',
                    selected
                      ? 'border-brand/40 bg-brand-soft/30'
                      : 'border-line',
                  )}
                >
                  <div className="flex items-start gap-3">
                    {selectionMode && (
                      <span
                        className={classNames(
                          'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border transition',
                          selected
                            ? 'border-brand bg-brand text-white dark:text-[#1a1830]'
                            : 'border-line bg-surface text-transparent',
                        )}
                      >
                        <Check className="size-3" strokeWidth={3} />
                      </span>
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full bg-brand-soft px-2 py-0.5 text-[9.5px] font-semibold text-brand">
                          {sourceLabel(item.source)}
                        </span>
                        {meta && (
                          <span className={`rounded-full px-2 py-0.5 text-[9.5px] font-semibold ${meta.chip}`}>
                            {meta.label}
                          </span>
                        )}
                        {item.reviewedAt && (
                          <span className="flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[9.5px] font-semibold text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300">
                            <CheckCircle2 className="size-2.5" />
                            已复习
                          </span>
                        )}
                        <span className="text-[9.5px] text-muted">
                          {formatDateLabel(toDateKey(new Date(item.createdAt)))}
                          {item.reviewCount > 0 ? ` · 复习 ${item.reviewCount} 次` : ''}
                        </span>
                      </div>

                      <p className="mt-2 font-serif text-[16.5px] leading-7 text-ink">
                        {item.text}
                      </p>
                      {item.reasonZh && (
                        <p className="mt-1.5 text-[12px] leading-5 text-muted">{item.reasonZh}</p>
                      )}
                    </div>

                    {!selectionMode && (
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          void toggle(item);
                        }}
                        aria-label={item.reviewedAt ? '标记为待复习' : '标记已复习'}
                        className={classNames(
                          'flex size-8 shrink-0 items-center justify-center rounded-full transition active:scale-95',
                          item.reviewedAt
                            ? 'bg-surface2 text-muted active:bg-surface'
                            : 'bg-emerald-50 text-emerald-600 active:bg-emerald-100 dark:bg-emerald-400/10 dark:text-emerald-300',
                        )}
                      >
                        {item.reviewedAt ? (
                          <RotateCcw className="size-3.5" />
                        ) : (
                          <CheckCircle2 className="size-3.5" />
                        )}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {selectionMode && selectedIds.size > 0 && (
        <div
          className="fixed inset-x-0 z-40 mx-auto w-full max-w-[520px] px-4"
          style={{ bottom: 'calc(var(--nav-h, 4.25rem) + 0.5rem)' }}
        >
          <div className="flex items-center gap-2 rounded-2xl border border-line bg-surface p-2 shadow-float">
            <span className="pl-2 text-[12px] text-muted">已选 {selectedIds.size} 条</span>
            <button
              type="button"
              onClick={() => void removeSelected()}
              className="ml-auto flex min-h-[40px] items-center gap-1.5 rounded-xl bg-rose-500 px-4 text-[12.5px] font-semibold text-white active:bg-rose-600"
            >
              <Trash2 className="size-3.5" />
              删除
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
