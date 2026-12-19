// How many skills one search returns at most.
export const SEARCH_LIMIT = 5;

// Search patterns are grep -iE style (JS RegExp, case-insensitive), written by the model. Cap them.
export const MAX_PATTERN_LENGTH = 300;

// A pattern hit in a skill's name counts this many times a hit in its description.
export const NAME_WEIGHT = 3;

// Backend route: POST {query, need} as JSON, answers Hit[] (200) or an error message as text (4xx/5xx).
// `need` goes in the body, never the URL: URLs end up in logs and proxies.
export const SEARCH_PATH = "/search";

// Base URL of the fake backend in tests. .test never resolves (RFC 2606).
export const TEST_URL = "https://catalog.test";
