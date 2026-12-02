/**
 * Reusable Game Card, Featured Card, and Empty State Builders
 * Uses safe DOM construction (no unsafe innerHTML).
 */
import { storage } from '../storage.js';

function getDifficultyBadgeClass(difficulty) {
  const lower = (difficulty || '').toLowerCase();
  if (lower === 'easy') return 'badge badge-easy';
  if (lower === 'medium') return 'badge badge-medium';
  if (lower === 'hard') return 'badge badge-hard';
  return 'badge';
}

export function createImageWithFallback({ src, fallbackIcon, alt = '', className = '', lazy = true }) {
  const img = document.createElement('img');
  img.alt = alt;
  img.className = className;
  if (lazy) img.loading = 'lazy';
  img.src = src || fallbackIcon;

  img.addEventListener('error', () => {
    if (img.dataset.fallbackApplied === 'true') return;
    img.dataset.fallbackApplied = 'true';
    if (fallbackIcon && img.src !== fallbackIcon) {
      img.src = fallbackIcon;
    }
  });

  return img;
}

export function createFeaturedCard(game, onPlay) {
  const card = document.createElement('article');
  card.className = 'featured-card';

  const media = document.createElement('div');
  media.className = 'featured-media';

  if (game.cover) {
    const coverImg = document.createElement('img');
    coverImg.className = 'featured-cover';
    coverImg.src = game.cover;
    coverImg.alt = `${game.name} cover`;
    coverImg.addEventListener('error', () => {
      coverImg.remove();
      const fallback = document.createElement('div');
      fallback.className = 'featured-fallback';
      const iconImg = document.createElement('img');
      iconImg.src = game.icon;
      iconImg.alt = '';
      fallback.appendChild(iconImg);
      media.prepend(fallback);
    });
    media.appendChild(coverImg);
  } else {
    const fallback = document.createElement('div');
    fallback.className = 'featured-fallback';
    const iconImg = document.createElement('img');
    iconImg.src = game.icon;
    iconImg.alt = '';
    fallback.appendChild(iconImg);
    media.appendChild(fallback);
  }

  const scrim = document.createElement('div');
  scrim.className = 'featured-scrim';
  media.appendChild(scrim);

  const badgeRow = document.createElement('div');
  badgeRow.className = 'featured-badge-row';

  const featBadge = document.createElement('span');
  featBadge.className = 'badge badge-accent';
  featBadge.textContent = 'Featured';
  badgeRow.appendChild(featBadge);

  const catBadge = document.createElement('span');
  catBadge.className = 'badge';
  catBadge.textContent = game.category;
  badgeRow.appendChild(catBadge);

  media.appendChild(badgeRow);

  const body = document.createElement('div');
  body.className = 'featured-body';

  const info = document.createElement('div');
  info.className = 'featured-info';

  const title = document.createElement('h2');
  title.className = 'featured-title';
  title.textContent = game.name;

  const desc = document.createElement('p');
  desc.className = 'featured-desc';
  desc.textContent = game.description;

  info.append(title, desc);

  const playBtn = document.createElement('button');
  playBtn.type = 'button';
  playBtn.className = 'btn btn-primary featured-play-btn';
  playBtn.textContent = 'Play Now';
  playBtn.addEventListener('click', () => onPlay(game.id));

  body.append(info, playBtn);
  card.append(media, body);
  return card;
}

export function createGameCard(game, onPlay) {
  const card = document.createElement('article');
  card.className = 'game-card';

  const top = document.createElement('div');
  top.className = 'game-card-top';

  const thumb = document.createElement('div');
  thumb.className = 'game-card-thumb';

  if (game.cover) {
    const img = createImageWithFallback({
      src: game.cover,
      fallbackIcon: game.icon,
      alt: `${game.name} icon`,
      className: 'game-card-cover',
      lazy: true
    });
    img.addEventListener('error', () => {
      img.className = 'game-card-icon';
    });
    thumb.appendChild(img);
  } else {
    const img = createImageWithFallback({
      src: game.icon,
      fallbackIcon: 'assets/icons/logo.svg',
      alt: `${game.name} icon`,
      className: 'game-card-icon',
      lazy: true
    });
    thumb.appendChild(img);
  }

  const info = document.createElement('div');
  info.className = 'game-card-info';

  const titleRow = document.createElement('div');
  titleRow.className = 'game-card-title-row';

  const title = document.createElement('h3');
  title.className = 'game-card-title';
  title.textContent = game.name;
  titleRow.appendChild(title);

  const bestScore = storage.getBestScore(game.id);
  if (bestScore > 0) {
    const bestEl = document.createElement('span');
    bestEl.className = 'game-card-best';
    bestEl.textContent = `Best ${bestScore}`;
    titleRow.appendChild(bestEl);
  }

  const desc = document.createElement('p');
  desc.className = 'game-card-desc';
  desc.textContent = game.description;

  info.append(titleRow, desc);
  top.append(thumb, info);

  const footer = document.createElement('div');
  footer.className = 'game-card-footer';

  const tags = document.createElement('div');
  tags.className = 'game-card-tags';

  const catBadge = document.createElement('span');
  catBadge.className = 'badge';
  catBadge.textContent = game.category;
  tags.appendChild(catBadge);

  if (game.difficulty) {
    const diffBadge = document.createElement('span');
    diffBadge.className = getDifficultyBadgeClass(game.difficulty);
    diffBadge.textContent = game.difficulty;
    tags.appendChild(diffBadge);
  }

  const playBtn = document.createElement('button');
  playBtn.type = 'button';
  playBtn.className = 'btn btn-primary btn-sm';
  playBtn.textContent = 'Play';
  playBtn.setAttribute('aria-label', `Play ${game.name}`);
  playBtn.addEventListener('click', () => onPlay(game.id));

  footer.append(tags, playBtn);
  card.append(top, footer);
  return card;
}

export function createEmptyState({ title, description, actionLabel, onAction }) {
  const box = document.createElement('div');
  box.className = 'empty-state';

  const iconWrap = document.createElement('div');
  iconWrap.className = 'empty-state-icon';
  iconWrap.setAttribute('aria-hidden', 'true');
  iconWrap.textContent = '★';

  const heading = document.createElement('h3');
  heading.className = 'empty-state-title';
  heading.textContent = title;

  const desc = document.createElement('p');
  desc.className = 'empty-state-desc';
  desc.textContent = description;

  box.append(iconWrap, heading, desc);

  if (actionLabel && typeof onAction === 'function') {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-secondary btn-sm';
    btn.textContent = actionLabel;
    btn.addEventListener('click', onAction);
    box.appendChild(btn);
  }

  return box;
}
