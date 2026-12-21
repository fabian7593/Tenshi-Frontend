/**
 * The largest body the proxy lets through to a route handler. Next keeps 10 MB by default and hands a longer body over cut, so
 * the route reads a broken form: a PDF of 12 MB for the AI sources failed as if the connection had dropped. It covers the largest
 * file a route takes in one piece (a file of the AI sources, 20 MiB, `SOURCE_ROUTE_CEILING`) plus its form; the uploads in parts
 * send 4 to 8 MB at a time, under it. A test of the AI sources checks that it stays larger.
 */
export const PROXY_BODY_LIMIT = 21 * 1024 * 1024;
