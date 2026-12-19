export interface FAQItem {
  id: string;
  number: string;
  categoryId: string;
  question: string;
  answer: string;
}

export interface FAQCategory {
  id: string;
  code: string;
  title: string;
  shortTitle: string;
}

export const FAQ_CATEGORIES: FAQCategory[] = [
  {
    id: 'understanding-researchlens',
    code: '01',
    title: 'Understanding ResearchLens',
    shortTitle: 'Understanding',
  },
  {
    id: 'ai-research-intelligence',
    code: '02',
    title: 'AI & Research Intelligence',
    shortTitle: 'AI Intelligence',
  },
  {
    id: 'research-management',
    code: '03',
    title: 'Research Management',
    shortTitle: 'Management',
  },
  {
    id: 'trust-reliability',
    code: '04',
    title: 'Trust & Reliability',
    shortTitle: 'Trust',
  },
];

export const FAQ_ITEMS: FAQItem[] = [
  {
    id: 'q1-what-is-researchlens',
    number: 'Q1',
    categoryId: 'understanding-researchlens',
    question: 'What is ResearchLens, and how does it transform the research process?',
    answer:
      'ResearchLens is an AI-powered academic research and knowledge exploration platform designed to help researchers move beyond traditional literature searching. It brings research paper analysis, literature exploration, research gap discovery, paper comparison, and research development into a unified environment. Its purpose is to help researchers understand existing knowledge, identify meaningful research opportunities, and develop stronger academic ideas.',
  },
  {
    id: 'q2-who-is-it-for',
    number: 'Q2',
    categoryId: 'understanding-researchlens',
    question: 'Who is ResearchLens designed for?',
    answer:
      "ResearchLens is designed for students, undergraduate and postgraduate researchers, master's and PhD scholars, academic professionals, and independent researchers. Whether someone is exploring a research topic, reviewing academic literature, developing a thesis, or investigating unexplored research opportunities, ResearchLens provides tools to support the research journey.",
  },
  {
    id: 'q3-analyze-papers',
    number: 'Q3',
    categoryId: 'ai-research-intelligence',
    question: 'How does ResearchLens analyze academic research papers?',
    answer:
      'ResearchLens uses AI-powered analysis to help extract and organize meaningful information from research papers. Depending on the available document content and supported analysis features, researchers can explore abstracts, objectives, methodologies, findings, contributions, limitations, and future research directions. This helps transform complex academic documents into more structured and accessible research insights.',
  },
  {
    id: 'q4-identify-gaps',
    number: 'Q4',
    categoryId: 'ai-research-intelligence',
    question: 'Can ResearchLens help identify research gaps and unexplored opportunities?',
    answer:
      'Research gap discovery is one of the central goals of ResearchLens. By examining research literature, comparing existing contributions, and exploring documented limitations and future directions, the platform helps researchers investigate potentially unexplored areas. These insights can support the development of research questions and new research directions. AI-generated gap suggestions should always be validated against original academic publications.',
  },
  {
    id: 'q5-compare-papers',
    number: 'Q5',
    categoryId: 'ai-research-intelligence',
    question: 'Can I compare multiple research papers using ResearchLens?',
    answer:
      'Yes, where the relevant comparison features are available. ResearchLens is designed to help researchers examine multiple papers across important dimensions, including research objectives, methodologies, datasets, models, evaluation metrics, findings, contributions, limitations, and future research directions. Structured comparison helps reveal similarities, differences, methodological patterns, and potential research opportunities.',
  },
  {
    id: 'q6-thesis-proposal',
    number: 'Q6',
    categoryId: 'ai-research-intelligence',
    question: 'Can ResearchLens help me develop a thesis or research proposal?',
    answer:
      'ResearchLens supports the research development process by helping researchers explore literature, understand existing methodologies, identify potential research gaps, and refine research questions. These insights can contribute to thesis planning, topic selection, methodology exploration, and research proposal development. The researcher remains responsible for originality, academic judgment, and final scholarly decisions.',
  },
  {
    id: 'q7-upload-organize',
    number: 'Q7',
    categoryId: 'research-management',
    question: 'Can I upload, analyze, and organize my own research papers?',
    answer:
      'ResearchLens is designed to support a structured research workflow involving academic paper uploads, document analysis, and research library management. Researchers can work with their own research materials and organize their literature within the capabilities of the available platform features. PDF processing and analysis depend on document quality, file compatibility, and successful processing.',
  },
  {
    id: 'q8-reliability-security',
    number: 'Q8',
    categoryId: 'trust-reliability',
    question: 'How reliable are AI-generated insights, and is my research information secure?',
    answer:
      "ResearchLens uses AI to support research exploration and knowledge organization, not to replace scholarly judgment. AI-generated interpretations may contain inaccuracies, so important findings, references, and research claims should be checked against their original sources. Research materials should be handled according to the platform's actual privacy policies, security controls, and data-handling practices. Never promise absolute security or confidentiality without a verified technical and policy basis.",
  },
];
