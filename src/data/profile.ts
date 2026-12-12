export const profile = {
  name: "Yongzhe Wang",
  preferredName: "Ryan",
  displayName: "Yongzhe (Ryan) Wang",
  secondaryName: "Wang Yongzhe",
  role: "Master's student in computer science, University of Sydney",
  location: "Sydney, Australia",
  email: "ywan0556@uni.sydney.edu.au",
  lead: "I study how to make language models run faster, with a focus on speculative decoding and serving systems.",
  summary:
    "My research is on efficient LLM inference, mainly speculative decoding and serving systems, together with agentic systems and AI for condensed matter physics.",
  education: [
    {
      degree: "M.S. in Computer Science",
      school: "University of Sydney"
    },
    {
      degree: "B.Eng. in Communication Engineering",
      school: "Beijing University of Posts and Telecommunications"
    }
  ],
  lab: {
    name: "Future Machine Learning & Systems Lab (FutureMLS)",
    shortName: "FutureMLS Lab",
    href: "https://futuremls.org/",
    institution: "University of Sydney"
  },
  advisors: [
    { name: "Zhongzhu Zhou", href: "https://www.zhongzhuzhou.org/" },
    { name: "Shuaiwen Leon Song", href: "https://shuaiwen-leon-song.github.io/" }
  ],
  links: [
    { label: "Email", href: "mailto:ywan0556@uni.sydney.edu.au" },
    { label: "Google Scholar", href: "https://scholar.google.com/citations?user=Tu8xOHsAAAAJ" },
    { label: "GitHub", href: "https://github.com/ryanw0608" },
    { label: "LinkedIn", href: "https://www.linkedin.com/in/yongzhe-ryan-wang/" }
  ],
  currentFocus: [
    {
      id: "efficient-llm-inference",
      label: "Efficient LLM Inference",
      description:
        "Speculative decoding and system-level optimization for low-latency, high-throughput LLM serving."
    },
    {
      id: "agentic-systems",
      label: "Agentic and Multi-Agent Systems",
      description: "LLM agents, tool use, planning, collaboration, and reliable multi-agent workflows."
    },
    {
      id: "ai-condensed-matter",
      label: "AI for Condensed Matter Physics",
      description:
        "Machine learning and foundation models for physical modeling, simulation, materials, and scientific discovery."
    }
  ]
} as const;
