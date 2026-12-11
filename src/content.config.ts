import { defineCollection, reference } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";

import {
  paperReadingFields,
  refineLanguage,
  refinePaperVisibility
} from "@/lib/schema/frontmatter";

function contentId(collectionPath: string) {
  return ({ entry }: { entry: string }) =>
    entry.replace(new RegExp(`^content/${collectionPath}/`), "").replace(/\.(md|mdx)$/u, "");
}

const paperReading = defineCollection({
  loader: glob({
    pattern: "content/paper-reading/*.{md,mdx}",
    base: "./src",
    generateId: contentId("paper-reading")
  }),
  schema: paperReadingFields
    .extend({ related: z.array(reference("paper-reading")).default([]) })
    .superRefine((entry, ctx) => {
      refineLanguage(entry, ctx);
      refinePaperVisibility(entry, ctx);
    })
});

export const collections = {
  "paper-reading": paperReading
};
