// Keep the directory and search lexicon independent of the on-demand lessons.
import index from './guide-atlas-index.json' with { type: 'json' };

export const atlasIndex = index.chapters.map(
  ([title, enTitle, intro, enIntro, practice, enPractice, links, keywords], i) => ({
    id: 'atlas-' + (i + 1), title, intro, group: index.group, figure: 'atlas',
    paragraphs: [practice], related: links.split(' '), sources: [], keywords, terms:index.terms[i],
    en: [enTitle, enIntro, enPractice]
  })
);
