import { emptyState } from '../components/ui.js';

export async function mountNotFoundPage(container) {
  container.innerHTML = emptyState({
    title: '404 — Route Not Found',
    description: 'The requested CodeAtlas workspace page does not exist. Return to the Overview dashboard.',
    ctaLabel: 'Return to Overview',
    ctaHref: '#/',
  });
}
