// The gallery's one hash-route parser and its builders. Pure: no DOM, no three.js.

export type Route =
  | { kind: 'home' }
  | { kind: 'find'; query: string }
  | { kind: 'string-find'; query: string }
  | { kind: 'brand'; slug: string; lineage: string | null }
  | { kind: 'racquet'; id: string; colourway: string | null }
  | { kind: 'strings' }
  | { kind: 'string-brand'; slug: string }
  | { kind: 'string'; id: string; colour: string | null }
  | { kind: 'build'; id: string; colourway: string | null; query: string } // query '' when none
  // two racquets side by side, in the order they were picked, each with its build (a build page's query, '' for none)
  | { kind: 'compare'; a: string; b: string; builds: [string, string] }
  // step and beat count from 1; a beat means following along, one string at a time; query: a build's, '' when none
  | { kind: 'stringing'; id: string; colourway: string | null; step: number | null; beat: number | null; view: GuideView | null; how: GuideHow | null; query: string };

/** The guide drawn on the racquet alone (the default), or with the racquet on a stringing machine. */
export type GuideView = 'machine';
/** How the racquet is strung, when not two-piece. */
export type GuideHow = 'one-piece' | 'atw';
export interface GuideAt {
  step?: number | null;
  beat?: number | null;
  view?: GuideView | null;
  how?: GuideHow | null;
}

export type StringsRoute = Extract<Route, { kind: 'strings' | 'string-brand' | 'string' | 'string-find' }>;
export const isStringsRoute = (r: Route): r is StringsRoute => r.kind === 'strings' || r.kind === 'string-brand' || r.kind === 'string' || r.kind === 'string-find';

const SLUG = '[a-z0-9]+(?:-[a-z0-9]+)*';
const RACQUET = new RegExp(`^#/(${SLUG})(?:/(${SLUG}))?/?$`);
const BRAND = new RegExp(`^#/b/(${SLUG})(?:/(${SLUG}))?/?$`);
const STRING_BRAND = new RegExp(`^#/strings/b/(${SLUG})/?$`);
const STRING = new RegExp(`^#/strings/(${SLUG})(?:/(${SLUG}))?/?$`);
const FIND = /^#\/find\/?(?:\?(.*))?$/;
const STRING_FIND = /^#\/strings\/find\/?(?:\?(.*))?$/;
const BUILD = new RegExp(`^#/build/(${SLUG})(?:/(${SLUG}))?/?(?:\\?(.*))?$`);
const COMPARE = new RegExp(`^#/compare/(${SLUG})/(${SLUG})/?(?:\\?(.*))?$`);
const STRINGING = new RegExp(`^#/stringing/(${SLUG})(?:/(${SLUG}))?/?(?:\\?(.*))?$`);

/** Whole first segments that are never racquet ids. */
const RESERVED = /^#\/(strings|build|find|stringing|compare)(\/|\?|$)/;

const GUIDE_KEYS = ['step', 'beat', 'view', 'how'];
const count = (said: string | undefined): number | null => {
  const m = said === undefined ? null : /^([1-9][0-9]{0,2})$/.exec(said);
  return m ? Number(m[1]) : null;
};

/**
 * A stringing address's query: the guide's own `step=<n>` and `beat=<n>` (whole numbers from 1),
 * `view=machine` and `how=one-piece|atw`, and the build it was opened with, which is the rest.
 */
function guideOf(query: string | undefined): { step: number | null; beat: number | null; view: GuideView | null; how: GuideHow | null; query: string } {
  const parts = (query ?? '').split('&').filter(Boolean);
  const own = (key: string) => parts.find((p) => p.startsWith(`${key}=`))?.slice(key.length + 1);
  const how = own('how');
  const step = count(own('step'));
  return {
    step,
    beat: step === null ? null : count(own('beat')),
    view: own('view') === 'machine' ? 'machine' : null,
    how: how === 'one-piece' || how === 'atw' ? how : null,
    query: parts.filter((p) => !GUIDE_KEYS.some((k) => p.startsWith(`${k}=`))).join('&'),
  };
}

/** Reserved first segments (b, find, strings, build, stringing, compare) are tried before the racquet pattern; anything unreadable is home. */
export function parseHash(hash: string): Route {
  let m: RegExpExecArray | null;
  if ((m = FIND.exec(hash))) return { kind: 'find', query: m[1] ?? '' };
  if ((m = STRING_FIND.exec(hash))) return { kind: 'string-find', query: m[1] ?? '' };
  if ((m = BRAND.exec(hash))) return { kind: 'brand', slug: m[1], lineage: m[2] ?? null };
  if ((m = STRING_BRAND.exec(hash))) return { kind: 'string-brand', slug: m[1] };
  if (/^#\/strings\/b\/?$/.test(hash) || /^#\/strings\/?$/.test(hash)) return { kind: 'strings' };
  if ((m = COMPARE.exec(hash))) {
    const builds = buildsOf(m[3]);
    if (m[1] !== m[2] || builds[0] !== builds[1]) return { kind: 'compare', a: m[1], b: m[2], builds };
  }
  if ((m = BUILD.exec(hash))) return { kind: 'build', id: m[1], colourway: m[2] ?? null, query: m[3] ?? '' };
  if ((m = STRINGING.exec(hash))) return { kind: 'stringing', id: m[1], colourway: m[2] ?? null, ...guideOf(m[3]) };
  if ((m = STRING.exec(hash)) && m[1] !== 'b') return { kind: 'string', id: m[1], colour: m[2] ?? null };
  if (!RESERVED.test(hash) && (m = RACQUET.exec(hash))) return { kind: 'racquet', id: m[1], colourway: m[2] ?? null };
  return { kind: 'home' };
}

export function routeFor(id: string | null, colourway?: string | null): string {
  return id === null ? '#/' : colourway ? `#/${id}/${colourway}` : `#/${id}`;
}

export function brandSlug(brand: string): string {
  return brand.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

/** "#/b/<brand>" opens a brand's floor; "#/b/<brand>/<lineage>" opens it at that line's shelf. */
export function brandRoute(brand: string, lineage?: string | null): string {
  return lineage ? `#/b/${brandSlug(brand)}/${lineage}` : `#/b/${brandSlug(brand)}`;
}

/** `brand` is already a slug. */
export function stringsRoute(brand?: string | null): string {
  return brand ? `#/strings/b/${brand}` : '#/strings';
}

export function stringRoute(id: string, colour?: string | null): string {
  return colour ? `#/strings/${id}/${colour}` : `#/strings/${id}`;
}

/** The home floor with a filter on; with nothing picked, the home floor itself. */
export function findRoute(query: string): string {
  return query ? `#/find?${query}` : '#/';
}

export function stringFindRoute(query: string): string {
  return query ? `#/strings/find?${query}` : '#/strings';
}

/**
 * Two racquets held up against each other: a link that opens the comparison. A build (a build page's
 * query) goes in `a=` or `b=`, escaped, so a racquet can be held up against itself built another way.
 */
export function compareRoute(a: string, b: string, builds: readonly [string, string] = ['', '']): string {
  const query = [builds[0] && `a=${encodeURIComponent(builds[0])}`, builds[1] && `b=${encodeURIComponent(builds[1])}`].filter(Boolean).join('&');
  return `#/compare/${a}/${b}${query ? `?${query}` : ''}`;
}

function buildsOf(query: string | undefined): [string, string] {
  const parts = (query ?? '').split('&');
  const own = (key: string) => {
    const said = parts.find((p) => p.startsWith(`${key}=`))?.slice(key.length + 1) ?? '';
    try {
      return decodeURIComponent(said);
    } catch {
      return '';
    }
  };
  return [own('a'), own('b')];
}

export function buildRoute(id: string, colourway?: string | null, query = ''): string {
  return `#/build/${id}${colourway ? `/${colourway}` : ''}${query ? `?${query}` : ''}`;
}

/**
 * A racquet's stringing guide, with the build it is for (a build page's query), at a step when one
 * is given (from 1), and with whatever else of the guide's own (`more`) is not the default.
 */
export function stringingRoute(id: string, colourway?: string | null, step?: number | null, query = '', more: Omit<GuideAt, 'step'> = {}): string {
  const q = [
    query,
    more.how ? `how=${more.how}` : '',
    more.view ? `view=${more.view}` : '',
    step ? `step=${step}` : '',
    step && more.beat ? `beat=${more.beat}` : '',
  ].filter(Boolean).join('&');
  return `#/stringing/${id}${colourway ? `/${colourway}` : ''}${q ? `?${q}` : ''}`;
}
