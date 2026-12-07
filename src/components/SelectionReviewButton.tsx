import { useCallback, useEffect, useState } from 'react';
import { BookmarkPlus } from 'lucide-react';
import { addReviewItem } from '../lib/db';
import { useToast } from './Toast';

interface SelectionPayload {
  text: string;
  left: number;
  top: number;
  context?: string;
}

const MAX_SELECTION_CHARS = 500;
const BUTTON_WIDTH = 148;

function isEditableTarget(node: Node | null): boolean {
  if (!node) return true;
  const element = node instanceof Element ? node : node.parentElement;
  if (!element) return true;
  return Boolean(
    element.closest(
      'input, textarea, select, [contenteditable="true"], [data-no-review-selection]',
    ),
  );
}

function selectedContext(node: Node | null): string | undefined {
  const element = node instanceof Element ? node : node?.parentElement;
  const block = element?.closest('p, li, article, section, div');
  const text = block?.textContent?.replace(/\s+/g, ' ').trim();
  if (!text) return undefined;
  return text.slice(0, 240);
}

/** 全局：选中页面文字后浮出「加入复习本」。 */
export function SelectionReviewButton() {
  const toast = useToast();
  const [payload, setPayload] = useState<SelectionPayload | null>(null);

  const captureSelection = useCallback(() => {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
      setPayload(null);
      return;
    }
    const text = selection.toString().replace(/\s+/g, ' ').trim();
    if (!text || text.length > MAX_SELECTION_CHARS) {
      setPayload(null);
      return;
    }
    const anchor = selection.anchorNode;
    if (isEditableTarget(anchor)) {
      setPayload(null);
      return;
    }

    const range = selection.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    if (!rect || (rect.width === 0 && rect.height === 0)) {
      setPayload(null);
      return;
    }

    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const left = Math.min(
      Math.max(8, rect.left + rect.width / 2 - BUTTON_WIDTH / 2),
      Math.max(8, viewportWidth - BUTTON_WIDTH - 8),
    );
    const above = rect.top > 52;
    const top = above ? rect.top - 44 : Math.min(rect.bottom + 8, viewportHeight - 60);

    setPayload({
      text,
      left,
      top,
      context: selectedContext(anchor),
    });
  }, []);

  useEffect(() => {
    const schedule = () => window.setTimeout(captureSelection, 0);
    const hide = () => setPayload(null);

    document.addEventListener('mouseup', schedule, { passive: true });
    document.addEventListener('touchend', schedule, { passive: true });
    document.addEventListener('keyup', schedule);
    window.addEventListener('scroll', hide, true);
    window.addEventListener('resize', hide);
    return () => {
      document.removeEventListener('mouseup', schedule);
      document.removeEventListener('touchend', schedule);
      document.removeEventListener('keyup', schedule);
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('resize', hide);
    };
  }, [captureSelection]);

  if (!payload) return null;

  const add = async () => {
    const current = payload;
    setPayload(null);
    window.getSelection()?.removeAllRanges();
    const result = await addReviewItem({
      text: current.text,
      source: 'selection',
      context: current.context,
    });
    toast(result.duplicate ? '这条已经在复习本里了' : '已加入复习本', 'success');
  };

  return (
    <button
      type="button"
      data-no-review-selection
      onPointerDown={(event) => event.preventDefault()}
      onClick={() => void add()}
      style={{ left: payload.left, top: payload.top, width: BUTTON_WIDTH }}
      className="fixed z-[70] flex min-h-[38px] items-center justify-center gap-1.5 rounded-full border border-brand/20 bg-brand px-3 text-[12px] font-semibold text-white shadow-float active:scale-95 dark:text-[#1a1830]"
      aria-label="将选中的文字加入复习本"
    >
      <BookmarkPlus className="size-3.5" />
      加入复习本
    </button>
  );
}
