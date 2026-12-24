/**
 * Where a tapped notification or a link goes. Only routes we know are followed, so a malformed or
 * hostile value can never navigate somewhere unexpected.
 */
const SAFE_ROUTES = [
  /^\/home$/,
  /^\/meet(\/liked)?$/,
  /^\/notifications$/,
  /^\/verify$/,
  /^\/profile(\/edit)?$/,
  /^\/connections(\/requests)?$/,
  /^\/users\/[0-9a-f-]{36}$/,
  /^\/circles\/(mine|[0-9a-f-]{36})$/,
  /^\/(promos|support|recap|compliments|thrift\/(mine|sell))$/,
  /^\/(posts|plans|events|chats|games|calls|thrift)\/[0-9a-f-]{36}$/,
];

/** Names the server uses that are not screens of their own. */
const ALIASES: Record<string, string> = { '/home': '/' };

export function routeFromNotification(data: Record<string, unknown> | null): string | null {
  const route = data?.route;
  if (typeof route !== 'string' || !SAFE_ROUTES.some((pattern) => pattern.test(route))) return null;
  return ALIASES[route] ?? route;
}

/** The path inside a link: `gatherly://events/1`, or `exp://host/--/events/1` in Expo Go. */
export function pathOfLink(url: string): string | null {
  const match = /(?:^gatherly:\/\/\/?|\/--\/)([^?#]+)/.exec(url);
  return match ? `/${match[1]}` : null;
}
