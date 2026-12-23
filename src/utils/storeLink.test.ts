import { storeLink } from './storeLink';

describe('storeLink', () => {
  it('returns an https link, without outer spaces', () => {
    expect(storeLink(' https://store.test/p/1?c=red ')).toBe('https://store.test/p/1?c=red');
  });

  it.each([
    'http://store.test/p/2',
    'intent://scan/#Intent;end',
    'javascript:alert(1)',
    'tel:+15550100',
    'https:store.test/p/3',
    '//store.test/p/4',
    'store.test/p/5',
    'https://',
    'https://bad host/p/6',
    'not a link',
    '',
    '   ',
    null,
    undefined,
  ])('refuses %p', (link) => {
    expect(storeLink(link)).toBeNull();
  });
});
