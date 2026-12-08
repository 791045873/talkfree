import { useCallback, useEffect, useState } from 'react';

export const ROUTES = ['today', 'practice', 'story', 'history', 'review', 'settings'] as const;
export type Route = (typeof ROUTES)[number];

const APP_BASE = import.meta.env.BASE_URL.endsWith('/')
  ? import.meta.env.BASE_URL
  : `${import.meta.env.BASE_URL}/`;
const APP_BASE_PATH = APP_BASE.replace(/\/$/, '');

function pathForRoute(route: Route): string {
  return route === 'today' ? APP_BASE : `${APP_BASE}${route}`;
}

function routeFromPath(): Route {
  const path = window.location.pathname;
  if (path === APP_BASE || path === APP_BASE_PATH) return 'today';

  const prefix = `${APP_BASE_PATH}/`;
  if (!path.startsWith(prefix)) return 'today';

  const segment = path.slice(prefix.length).split('/')[0];
  return (ROUTES as readonly string[]).includes(segment) ? (segment as Route) : 'today';
}

function legacyHashRoute(): Route | null {
  const raw = window.location.hash.replace(/^#\/?/, '');
  return (ROUTES as readonly string[]).includes(raw) ? (raw as Route) : null;
}

function scrollToTop(): void {
  window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
}

/**
 * 使用 History API 的路由：
 * - /english/            -> today
 * - /english/practice    -> practice
 * - /english/story       -> story
 * - /english/history     -> history
 * - /english/review      -> review
 * - /english/settings    -> settings
 *
 * 开发环境 BASE_URL 为 /，生产 Docker 构建为 /english/。
 * 旧版 #/practice 链接会在首次加载时自动替换成 /english/practice。
 */
export function useAppRoute(): { route: Route; navigate: (route: Route) => void } {
  const [route, setRoute] = useState<Route>(() => legacyHashRoute() ?? routeFromPath());

  useEffect(() => {
    const legacy = legacyHashRoute();
    if (legacy) {
      window.history.replaceState(null, '', pathForRoute(legacy));
      setRoute(legacy);
    }

    const onPopState = () => {
      setRoute(routeFromPath());
      scrollToTop();
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((next: Route) => {
    const path = pathForRoute(next);
    if (window.location.pathname === path) {
      setRoute(next);
      return;
    }
    window.history.pushState(null, '', path);
    setRoute(next);
    scrollToTop();
  }, []);

  return { route, navigate };
}
