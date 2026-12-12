/** Prefix a site-relative path with Astro's configured BASE_URL. */
export function withBase(pathname = ""): string {
  return `${import.meta.env.BASE_URL}${pathname.replace(/^\/+/, "")}`;
}

/** alphaXiv discussions are shared by the revisions of a paper. */
export function alphaXivUrl(arxivId: string): string {
  return `https://www.alphaxiv.org/abs/${arxivId.replace(/v\d+$/i, "")}`;
}
