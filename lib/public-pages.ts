/** public SEO / landing-template pages: they render their own header/footer (see RouteShell) and are for guests */
export const isPublicContent = (path: string) =>
  path === "/" || path === "/guide" || path.startsWith("/guide/") || path === "/football" || path.startsWith("/football/");
