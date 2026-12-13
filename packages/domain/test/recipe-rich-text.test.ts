import { expect, it } from 'vitest';
import { textBlocks, inlineText } from '../../../apps/web/src/lib/recipe-rich-text';
it('preserves structured recipe formatting in Vores Kok', () => {
  const text = '## Gode raad\n\n- **Fold** dejen\n- *Vent* lidt\n\n3. Bag\n4. Afkoel\n\n> Hold oeje med skorpen\n\nLinje 1\nLinje 2';
  expect(textBlocks(text)).toEqual([
    { kind: 'heading', text: 'Gode raad' },
    { kind: 'ul', items: ['**Fold** dejen', '*Vent* lidt'], start: 1 },
    { kind: 'ol', items: ['Bag', 'Afkoel'], start: 3 },
    { kind: 'quote', text: 'Hold oeje med skorpen' },
    { kind: 'paragraph', text: 'Linje 1\nLinje 2' },
  ]);
  expect(inlineText('**Lun** og *bloed*')).toEqual([
    { kind: 'bold', text: 'Lun' },
    { kind: 'text', text: ' og ' },
    { kind: 'italic', text: 'bloed' },
  ]);
  expect(textBlocks(text).some(b => b.kind === 'ol' && b.start === 3)).toBe(true);
});
it('keeps HTML and incomplete formatting as ordinary text', () => {
  const text = '<img src=x onerror=alert(1)> **ufuldstaendig';
  expect(textBlocks(text)).toEqual([{ kind: 'paragraph', text }]);
  expect(inlineText(text)).toEqual([{ kind: 'text', text }]);
});
