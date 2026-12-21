/**
 * Where the app is running. A copy served from a …/preview/ folder (to try a new version before it
 * goes live) keeps its own calendar, settings and offline files, so it never mixes with the real app.
 */
export const IS_PREVIEW = /\/preview\//.test(globalThis.location?.pathname || '');
export const NAMESPACE = IS_PREVIEW ? 'brossage-test' : 'brossage';
