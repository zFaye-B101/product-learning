import { searchArticles } from './search.js';
let articles = [];
self.onmessage = event => {
  const { type, id, query, filters, data } = event.data;
  if (type === 'init') { articles = data; self.postMessage({ type: 'ready' }); return; }
  if (type === 'search') self.postMessage({ type: 'results', id, results: searchArticles(articles, query, filters) });
};
