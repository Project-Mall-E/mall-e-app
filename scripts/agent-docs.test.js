const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

const DOCS = ['AGENTS.md', '.cursor/rules/react-native-best-practices.mdc'];
const FILE_NAME = /\.(md|mdc|js|jsx|ts|tsx|json|sh|sql|yml)$/;

// A slash alone is not enough: prose has "transform/opacity" and repository names.
const looksLikePath = (word) =>
  FILE_NAME.test(word) ||
  (word.includes('/') &&
    (word.startsWith('.') || word.endsWith('/') || fs.existsSync(path.join(root, word.split('/')[0]))));

/** Every word in the text that names a file or a folder. Globs and URLs do not. */
function namedPaths(text) {
  return text
    .replace(/^globs:.*$/m, '')
    .replace(/https?:\/\/[^\s)]+/g, '')
    .split(/[\s`()[\]<>"',;|]+/)
    .map((word) => word.replace(/^\*\*/, '').replace(/(\*\*|[.:])+$/, ''))
    .filter((word) => !word.includes('*') && /[\w]/.test(word))
    .filter(looksLikePath);
}

const missingPaths = (text) => namedPaths(text).filter((file) => !fs.existsSync(path.join(root, file)));

describe('agent docs', () => {
  it.each(DOCS)('%s names only paths that exist', (doc) => {
    expect(namedPaths(read(doc)).length).toBeGreaterThan(0);
    expect(missingPaths(read(doc))).toEqual([]);
  });

  it('reports a path that does not exist', () => {
    const text = 'Read **.agents/gone/SKILL.md**, `src/nowhere/` and missing.json, not `README.md` or transform/opacity.';
    expect(missingPaths(text)).toEqual(['.agents/gone/SKILL.md', 'src/nowhere/', 'missing.json']);
    expect(missingPaths('See scripts/gone and README.md.')).toEqual(['scripts/gone']);
  });

  it('keeps the skills sync writing to a folder that exists', () => {
    const [, target] = read('scripts/sync-react-native-skills.sh').match(/^TARGET_DIR="\$REPO_ROOT\/(.+)"$/m);
    expect(missingPaths(`\`${target}\``)).toEqual([]);
  });
});
