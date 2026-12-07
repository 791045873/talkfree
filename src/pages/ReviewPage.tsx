import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  BookMarked,
  BookmarkPlus,
  CheckCircle2,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import type { ReviewItem } from '../types';
import { db, addReviewItem, deleteReviewItem, toggleReviewItemReviewed } from '../lib/db';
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

  const dueCount = items.filter((item) => !item.reviewedAt).length;
  const reviewedCount = items.length - dueCount;

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    return items.filter((item) => {
      if (filter === 'due' && item.reviewedAt) return false;
      if (filter === 'reviewed' && !item.reviewedAt) return false;
      if (!keyword) return true;
      return [item.text, item.originalText, item.reasonZh]
        .filter(Boolean)
        .some((value) => value!.toLowerCase().includes(keyword));
    });
  }, [items, filter, query]);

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

  const remove = async (item: ReviewItem) => {
    if (item.id === undefined) return;
    await deleteReviewItem(item.id);
    toast('已从复习本删除', 'success');
  };

  const toggle = async (item: ReviewItem) => {
    if (item.id === undefined) return;
    await toggleReviewItemReviewed(item.id);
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
          <div className="flex items-center gap-1.5">
            <div className="flex min-w-0 flex-1 gap-1 rounded-2xl bg-surface2 p-1">
              {(Object.keys(FILTER_LABELS) as ReviewFilter[]).map((value) => {
                const count =
                  value === 'all' ? items.length : value === 'due' ? dueCount : reviewedCount;
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setFilter(value)}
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
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="搜索复习本"
              aria-label="搜索复习本"
              className="min-h-[42px] w-full rounded-2xl border border-line bg-surface pl-9 pr-3 text-[13px] text-ink placeholder:text-muted focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand-soft"
            />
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
        <div className="mt-3 space-y-2.5">
          {filtered.map((item) => {
            const meta = item.correctionType ? CORRECTION_TYPE_META[item.correctionType] : null;
            return (
              <article
                key={item.id}
                className="rounded-2xl border border-line bg-surface px-4 py-3.5 shadow-card"
              >
                <div className="flex items-start gap-3">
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

                    {item.originalText && item.originalText !== item.text && (
                      <p className="mt-2 text-[12.5px] leading-5 text-muted line-through decoration-muted">
                        {item.originalText}
                      </p>
                    )}
                    <p className="mt-1 font-serif text-[16.5px] leading-7 text-ink">{item.text}</p>
                    {item.reasonZh && (
                      <p className="mt-1.5 text-[12px] leading-5 text-muted">{item.reasonZh}</p>
                    )}
                  </div>

                  <div className="flex shrink-0 flex-col gap-1.5">
                    <button
                      type="button"
                      onClick={() => void toggle(item)}
                      aria-label={item.reviewedAt ? '标记为待复习' : '标记已复习'}
                      className={classNames(
                        'flex size-8 items-center justify-center rounded-full transition active:scale-95',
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
                    <button
                      type="button"
                      onClick={() => void remove(item)}
                      aria-label="从复习本删除"
                      className="flex size-8 items-center justify-center rounded-full bg-surface2 text-muted transition active:scale-95 active:text-rose-500"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
