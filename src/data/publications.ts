import { alphaXivUrl } from "@/lib/paths";

/*
 * Publications — real, public papers only (see CLAUDE.md: no fake entries).
 * Venue is the public status only: keep "arXiv preprint" until a paper is
 * formally accepted, then update `venue` and `year`.
 */

export interface PublicationAuthor {
  name: string;
  /** The site owner — rendered in bold. */
  me?: boolean;
  /** Core contributor (†), as marked on the paper itself. */
  core?: boolean;
}

export interface PublicationLink {
  label: string;
  href: string;
}

export interface Publication {
  id: string;
  title: string;
  authors: PublicationAuthor[];
  authorNote?: string;
  venue: string;
  year: number;
  date: string;
  summary: string;
  /** Short result for the homepage, with its comparison and settings. */
  takeaway?: string;
  results?: {
    metrics: { value: string; label: string }[];
    conditions: string;
    detail: string;
  };
  figure?: {
    light: string;
    dark: string;
    /** Static final-frame SVGs for prefers-reduced-motion and the pause toggle. */
    static?: { light: string; dark: string };
    alt: string;
    caption?: string;
    width: number;
    height: number;
    /** Background of each SVG, so the card around it matches seamlessly. */
    background?: { light: string; dark: string };
  };
  links: PublicationLink[];
  bibtex?: string;
}

export const publications: Publication[] = [
  {
    id: "arbora",
    title: "Arbora: Candidate-Aware Mixture of Speculators for Block Diffusion Drafters",
    authors: [
      { name: "Yongzhe Wang", me: true, core: true },
      { name: "Fengxiang Bie", core: true },
      { name: "Yiyang Guo" },
      { name: "Ziyan Chen" },
      { name: "Cheng Luo" },
      { name: "Zunhai Su" },
      { name: "Xiaoxia Wu" },
      { name: "Tianyi Zhang" },
      { name: "Shuaiwen Leon Song" },
      { name: "Zhongzhu Zhou", core: true }
    ],
    authorNote: "† core contributors",
    venue: "arXiv preprint",
    takeaway:
      "Arbora improved throughput by 21.6% over DFlash2 on average across four target models at temperature zero.",
    year: 2026,
    date: "2026-12-01",
    summary:
      "Arbora builds a tree from the candidate tokens proposed by a frozen block diffusion drafter. The target model verifies several paths in one pass, accepting more tokens per step while preserving its output.",
    results: {
      metrics: [
        { value: "+25.5%", label: "Acceptance length" },
        { value: "+21.6%", label: "Throughput" }
      ],
      conditions: "Compared with DFlash2, averaged over four target models on public benchmarks at T=0.",
      detail: "On Qwen3-8B at T=0, Arbora runs 4.6× as fast as the target model alone."
    },
    figure: {
      light: "media/publications/arbora/arbora-light.svg",
      dark: "media/publications/arbora/arbora-dark.svg",
      static: {
        light: "media/publications/arbora/arbora-light-static.svg",
        dark: "media/publications/arbora/arbora-dark-static.svg"
      },
      alt: "One decoding step on a toy example, as an animation in five stages. One draft pass: the frozen block diffusion drafter proposes several candidate tokens at every position of the block. DFlash2: it keeps only the best next token at each position, so the target verifies one path and rejects a token although the correct token is a candidate. Path scorer: it scores each candidate given the token before it, and the highest-scoring paths form a tree. Arbora experts: each Arbora expert gives its own draft in the same batched pass and adds candidates. Verify Arbora's tree: the target verifies the whole tree in one forward pass. Tokens per step in this example: DFlash2 2, Arbora without experts 4, Arbora 5.",
      caption: "One decoding step with illustrative tokens, scores and counts.",
      width: 1000,
      height: 456,
      background: { light: "#ffffff", dark: "#0d1117" }
    },
    links: [
      { label: "arXiv", href: "https://arxiv.org/abs/2611.38735" },
      { label: "alphaXiv", href: alphaXivUrl("2611.38735") },
      { label: "Code", href: "https://github.com/FutureMLS-Lab/Arbora" },
      { label: "Weights", href: "https://huggingface.co/FutureMLS-Lab/Arbora" }
    ],
    bibtex: `@misc{wang2026arbora,
  title         = {Arbora: Candidate-Aware Mixture of Speculators for Block Diffusion Drafters},
  author        = {Wang, Yongzhe and Bie, Fengxiang and Guo, Yiyang and Chen, Ziyan and Luo, Cheng and
                   Su, Zunhai and Wu, Xiaoxia and Zhang, Tianyi and Song, Shuaiwen Leon and Zhou, Zhongzhu},
  year          = {2026},
  eprint        = {2611.38735},
  archivePrefix = {arXiv},
  primaryClass  = {cs.CL},
  url           = {https://arxiv.org/abs/2611.38735}
}`
  }
];

export interface NewsItem {
  date: string;
  html: string;
  /** Publication ID if this just announces the paper and its links. */
  release?: string;
}

/* Short dated updates for the homepage. `html` is trusted, authored here. */
export const news: NewsItem[] = [
  {
    date: "2026-12",
    release: "arbora",
    html: 'Arbora is out on <a href="https://arxiv.org/abs/2611.38735" rel="noopener noreferrer">arXiv</a>, with <a href="https://github.com/FutureMLS-Lab/Arbora" rel="noopener noreferrer">code</a> and <a href="https://huggingface.co/FutureMLS-Lab/Arbora" rel="noopener noreferrer">weights</a>.'
  }
];
