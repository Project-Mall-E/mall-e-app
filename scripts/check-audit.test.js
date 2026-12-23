const { checkAudit } = require('./check-audit');

const advisory = (id, name, severity) => ({
  name,
  severity,
  title: `${name} problem`,
  url: `https://github.com/advisories/${id}`,
});
const report = (...via) => ({ vulnerabilities: { parent: { via: ['child'] }, child: { via } } });
const exception = (id, name, reviewBy = '2030-02-01') => ({
  id,
  package: name,
  reason: 'build tool only',
  reviewBy,
});
const ids = (list) => list.map((entry) => entry.id);

describe('checkAudit', () => {
  it('blocks high and critical advisories that are not listed', () => {
    const result = checkAudit(
      report(
        advisory('GHSA-high', 'a', 'high'),
        advisory('GHSA-crit', 'b', 'critical'),
        advisory('GHSA-mod', 'c', 'moderate'),
      ),
      [],
      '2030-01-01',
    );
    expect(ids(result.blocking)).toEqual(['GHSA-high', 'GHSA-crit']);
  });

  it('allows a listed advisory but not a new one in the same package', () => {
    const result = checkAudit(
      report(advisory('GHSA-old', 'a', 'high'), advisory('GHSA-new', 'a', 'high')),
      [exception('GHSA-old', 'a')],
      '2030-01-01',
    );
    expect(ids(result.blocking)).toEqual(['GHSA-new']);
  });

  it('reports overdue and unused exceptions', () => {
    const result = checkAudit(
      report(advisory('GHSA-old', 'a', 'high')),
      [exception('GHSA-old', 'a', '2029-12-31'), exception('GHSA-gone', 'b')],
      '2030-01-01',
    );
    expect(ids(result.overdue)).toEqual(['GHSA-old']);
    expect(ids(result.unused)).toEqual(['GHSA-gone']);
  });

  it('fails when the audit did not run', () => {
    expect(() => checkAudit({ error: { code: 'ENETUNREACH' } }, [], '2030-01-01')).toThrow(
      'ENETUNREACH',
    );
  });

  it('rejects an exception without a review date', () => {
    expect(() => checkAudit(report(), [exception('GHSA-old', 'a', '')], '2030-01-01')).toThrow(
      'reviewBy',
    );
  });
});
