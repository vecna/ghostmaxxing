import { describe, expect, it } from 'vitest';
import { followUrl, renderPosts, serverFrom, shortDate } from '../../pages-js/fediverse.js';

describe('the server of the person', () => {
  it.each([
    ['mastodon.social', 'mastodon.social'],
    ['  Mastodon.Social  ', 'mastodon.social'],
    ['@name@mastodon.social', 'mastodon.social'],
    ['name@mastodon.social', 'mastodon.social'],
    ['https://mastodon.social/@name', 'mastodon.social'],
    ['https://social.example.org/users/name?x=1#top', 'social.example.org'],
    ['mastodon.social/explore', 'mastodon.social'],
    ['münchen.social', 'xn--mnchen-3ya.social'],
    ['social.example.org:8443', 'social.example.org:8443'],
  ])('finds the host in %s', (text, host) => {
    expect(serverFrom(text)).toBe(host);
  });

  it.each([
    '', null, undefined, 'mastodon', '@name', 'my server.social', 'https://', '127.0.0.1', 'localhost',
    'javascript:alert(1)', '..', 'a..b',
  ])('refuses %s', text => {
    expect(serverFrom(text)).toBeNull();
  });
});

it('the Follow link sends the address of the actor to the server of the person', () => {
  const url = new URL(followUrl('mastodon.social', 'video'));
  expect(url.origin + url.pathname).toBe('https://mastodon.social/authorize_interaction');
  expect([...url.searchParams]).toEqual([['uri', 'https://ghostmaxxing.vecna.eu/federation/actors/video']]);
});

it('a date does not change with the time zone of the reader', () => {
  expect(shortDate('2026-08-05T23:59:00.000Z')).toBe('5 Aug 2026');
});

describe('the recent posts', () => {
  const item = (more = {}) => ({
    id: 'one', url: 'https://ghostmaxxing.vecna.eu/posts/one', createdAt: '2026-12-23T07:30:46.000Z',
    title: 'New Ghostyle: editor-steep-farm-90', media: null, ...more,
  });
  const render = (items, posts = items.length) => {
    const node = document.createElement('div');
    renderPosts(node, { posts, items });
    return node;
  };

  it('shows the picture, the title, the date and the number of posts', () => {
    const node = render([item({
      media: { type: 'image', thumbnailUrl: 'https://ghostmaxxing.vecna.eu/clipboard/a.png', alt: 'The pattern' },
    })], 12);
    expect(node.querySelector('.fedi-account__count').textContent).toMatch(/\b12\b/);
    expect(node.querySelector('a').href).toBe('https://ghostmaxxing.vecna.eu/posts/one');
    expect(node.querySelector('img').alt).toBe('The pattern');
    expect(node.querySelector('time').dateTime).toBe('2026-12-23T07:30:46.000Z');
  });

  it('says that a post is a clip, and does not repeat its title as alternative text', () => {
    const node = render([item({
      title: 'A clip', media: { type: 'video', thumbnailUrl: 'https://ghostmaxxing.vecna.eu/thumbnails/a.jpg', alt: 'A clip' },
    })]);
    expect(node.querySelector('time').dateTime).toBe('2026-12-23T07:30:46.000Z');
    expect(node.querySelector('img').alt).toBe('');
  });

  it('shows the title of a post without a picture as text, not as markup', () => {
    const node = render([item({ title: '<img src=x onerror=alert(1)>' })]);
    expect(node.querySelector('img')).toBeNull();
    expect(node.querySelector('.fedi-post__text').textContent).toBe('<img src=x onerror=alert(1)>');
  });

  it('ignores a post with an address that is not a web address', () => {
    expect(render([item({ url: 'javascript:alert(1)' })]).querySelector('a')).toBeNull();
  });

  it('says that an account has no posts', () => {
    const node = render([]);
    expect(node.querySelector('.fedi-post')).toBeNull();
    expect(node.textContent).not.toBe('');
  });
});
