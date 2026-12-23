/**
 * @module fediverse
 * @description The accounts of `fediverse.html`: their recent posts, the Follow
 * buttons and the copy of an address.
 *
 * A person follows from their own server. A page cannot know that server, so it
 * asks one time and keeps the answer in this browser. Then each Follow button is
 * a normal link to a page of that server, where the person is logged in. This
 * page sends no request to that server and does not keep the account name.
 */
import { PRODUCTION_ORIGIN, backendUrl } from '../lab-js/backend-url.js';

export const SERVER_KEY = 'gm-fediverse-server';

/**
 * Find the server in the text that a person wrote: a server name, a full
 * address (`@name@server`) or the web address of a page.
 *
 * @param {string} text
 * @returns {string|null} The host name, or null if the text has none.
 */
export function serverFrom(text) {
  let host = String(text ?? '').trim().toLowerCase();
  host = host.replace(/^[a-z][a-z0-9+.-]*:\/\//, '').replace(/[/?#].*$/, '');
  host = host.slice(host.lastIndexOf('@') + 1);
  if (!host || /\s/.test(host)) return null;
  try {
    const url = new URL(`https://${host}`);
    return /^([a-z0-9-]+\.)+(?!\d+$)[a-z0-9-]{2,}$/.test(url.hostname) ? url.host : null;
  } catch {
    return null;
  }
}

/**
 * The page that opens an account on the server of the person. Mastodon defined
 * the path. Misskey, Pixelfed and Friendica have it too.
 *
 * @param {string} server Host name from {@link serverFrom}.
 * @param {string} handle Ghostmaxxing account, without `@`.
 * @returns {string}
 */
export function followUrl(server, handle) {
  // The address of the actor, not `name@server`: Pixelfed accepts a URL only.
  const actor = `${PRODUCTION_ORIGIN}/federation/actors/${handle}`;
  return `https://${server}/authorize_interaction?uri=${encodeURIComponent(actor)}`;
}

/** @param {string} iso @returns {string} For example `5 Aug 2026`. */
export function shortDate(iso) {
  return new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
  });
}

function httpUrl(value) {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

/** One post: a picture with its title, or the title alone. */
function postCard(item) {
  const href = httpUrl(item.url);
  if (!href) return null;
  const card = element('a', 'fedi-post');
  card.href = href;
  const title = element('span', 'fedi-post__title', item.title);
  const picture = httpUrl(item.media?.thumbnailUrl);
  if (picture) {
    const image = element('img', 'fedi-post__picture');
    image.src = picture;
    // The title is beside the picture, so the same text again has no use.
    image.alt = item.media.alt && item.media.alt !== item.title ? item.media.alt : '';
    image.loading = 'lazy';
    image.decoding = 'async';
    card.append(image, title);
  } else {
    const square = element('span', 'fedi-post__text');
    square.append(title);
    card.append(square);
  }
  const kind = item.media?.type === 'video' ? 'Clip, ' : '';
  const date = element('time', 'fedi-post__date', kind + shortDate(item.createdAt));
  date.dateTime = item.createdAt;
  card.append(date);
  return card;
}

/**
 * Write the recent posts of one account.
 *
 * @param {Element} container
 * @param {{posts:number, items:Object[]}} account One entry of `GET /api/fediverse`.
 */
export function renderPosts(container, account) {
  const cards = account.items.map(postCard).filter(Boolean);
  if (!cards.length) {
    container.replaceChildren(element('p', 'fedi-account__count', 'No posts yet.'));
    return;
  }
  const list = element('ul', 'fedi-posts');
  for (const card of cards) {
    const entry = element('li');
    entry.append(card);
    list.append(entry);
  }
  const count = account.posts === 1 ? '1 post' : `${account.posts} posts`;
  container.replaceChildren(element('p', 'fedi-account__count', count), list);
}

async function loadPosts(accounts, status) {
  status.textContent = 'Loading the recent posts…';
  try {
    const response = await fetch(backendUrl('/api/fediverse'), { headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error(String(response.status));
    const body = await response.json();
    for (const account of body.accounts) {
      const container = accounts.get(account.handle)?.querySelector('[data-posts]');
      if (container) renderPosts(container, account);
    }
    status.textContent = '';
  } catch {
    status.textContent = 'The recent posts did not load. You can follow the accounts without them.';
  }
}

/** The server name in this browser. Without storage it lasts until the page closes. */
function serverStore() {
  let current = null;
  try { current = serverFrom(localStorage.getItem(SERVER_KEY)); } catch { /* storage is off */ }
  return {
    get: () => current,
    set(server) {
      current = server;
      try {
        if (server) localStorage.setItem(SERVER_KEY, server);
        else localStorage.removeItem(SERVER_KEY);
      } catch { /* storage is off */ }
    },
  };
}

function setUpFollow(accounts) {
  const byId = id => document.getElementById(id);
  const dialog = byId('fedi-dialog');
  const input = byId('fedi-input');
  const error = byId('fedi-error');
  const store = serverStore();
  const links = [...accounts].map(([handle, node]) => ({ handle, link: node.querySelector('[data-follow]') }));
  let waiting = null; // the Follow link that opened the dialog

  function update() {
    const server = store.get();
    byId('fedi-server').hidden = !server;
    byId('fedi-server-name').textContent = server || '';
    for (const { handle, link } of links) {
      link.href = server ? followUrl(server, handle) : '#follow';
      link.target = server ? '_blank' : '';
      link.rel = server ? 'noopener noreferrer' : '';
    }
  }

  function ask(link) {
    waiting = link;
    error.textContent = '';
    input.removeAttribute('aria-invalid');
    input.value = store.get() || '';
    byId('fedi-submit').textContent = link ? 'Open my server' : 'Save server';
    dialog.showModal();
  }

  for (const { link } of links) {
    link.addEventListener('click', event => {
      if (store.get()) return;
      event.preventDefault();
      ask(link);
    });
  }
  byId('fedi-form').addEventListener('submit', event => {
    event.preventDefault();
    const server = serverFrom(input.value);
    const own = server === new URL(PRODUCTION_ORIGIN).host;
    if (!server || own) {
      error.textContent = own
        ? 'Ghostmaxxing has no accounts for readers. Write the server where you have your account.'
        : 'This is not the name of a server. An example is mastodon.social.';
      input.setAttribute('aria-invalid', 'true');
      input.focus();
      return;
    }
    store.set(server);
    update();
    dialog.close();
    waiting?.click();
  });
  byId('fedi-cancel').addEventListener('click', () => dialog.close());
  byId('fedi-server-change').addEventListener('click', () => ask(null));
  byId('fedi-server-forget').addEventListener('click', () => {
    store.set(null);
    update();
    links[0].link.focus(); // the button that had the focus is hidden now
  });
  update();
}

function setUpCopy(accounts) {
  for (const node of accounts.values()) {
    const button = node.querySelector('[data-copy]');
    const address = node.querySelector('.fedi-account__address code');
    button.hidden = false;
    button.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(address.textContent);
        button.textContent = 'Copied';
        setTimeout(() => { button.textContent = 'Copy address'; }, 1600);
      } catch {
        // No permission for the clipboard: select the address for a manual copy.
        getSelection().selectAllChildren(address);
      }
    });
  }
}

const accounts = new Map([...document.querySelectorAll('[data-handle]')].map(node => [node.dataset.handle, node]));
if (accounts.size) {
  setUpFollow(accounts);
  setUpCopy(accounts);
  loadPosts(accounts, document.getElementById('fedi-status'));
}
