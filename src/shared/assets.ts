/** Where the panel's address serves a shipped photo: the bot serves the `assets/` folder at the root. */
export const assetUrl = (path: string): string => `/${path.replace(/^assets\//, '')}`
