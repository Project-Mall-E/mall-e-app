#!/usr/bin/env node
// Fails on a high or critical advisory in the shipped dependencies, unless
// audit-exceptions.json lists it.
const { spawnSync } = require('child_process');
const path = require('path');

const BLOCKING = ['high', 'critical'];

function findAdvisories(report) {
  // A failed audit (for example, no network) has no vulnerability map.
  if (!report || !report.vulnerabilities) {
    throw new Error(`npm audit gave no result: ${JSON.stringify(report?.error ?? report)}`);
  }
  const found = new Map();
  for (const { via } of Object.values(report.vulnerabilities)) {
    // A string names another affected package. An object is an advisory.
    for (const advisory of via.filter((entry) => typeof entry === 'object')) {
      const id = advisory.url.split('/').pop();
      found.set(`${id} ${advisory.name}`, {
        id,
        package: advisory.name,
        severity: advisory.severity,
        title: advisory.title,
      });
    }
  }
  return [...found.values()];
}

function checkAudit(report, exceptions, today) {
  const incomplete = exceptions.filter((e) => !e.id || !e.package || !e.reason || !e.reviewBy);
  if (incomplete.length > 0) {
    throw new Error(`Each exception needs id, package, reason and reviewBy: ${JSON.stringify(incomplete)}`);
  }
  const advisories = findAdvisories(report);
  const matches = (a, e) => a.id === e.id && a.package === e.package;
  return {
    blocking: advisories.filter(
      (a) => BLOCKING.includes(a.severity) && !exceptions.some((e) => matches(a, e)),
    ),
    overdue: exceptions.filter((e) => e.reviewBy < today),
    unused: exceptions.filter((e) => !advisories.some((a) => matches(a, e))),
  };
}

function main() {
  const root = path.join(__dirname, '..');
  const audit = spawnSync('npm', ['audit', '--omit=dev', '--json'], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  });
  const { blocking, overdue, unused } = checkAudit(
    JSON.parse(audit.stdout),
    require(path.join(root, 'audit-exceptions.json')),
    new Date().toISOString().slice(0, 10),
  );
  for (const e of overdue) {
    console.log(`::warning::Review is overdue for ${e.id} (${e.package}), due ${e.reviewBy}`);
  }
  for (const e of unused) {
    console.log(`::warning::${e.id} (${e.package}) is no longer reported. Remove it from the list.`);
  }
  for (const a of blocking) {
    console.log(`::error::${a.severity} advisory ${a.id} in ${a.package}: ${a.title}`);
  }
  if (blocking.length > 0) {
    process.exitCode = 1;
  } else {
    console.log('No new high or critical advisory.');
  }
}

if (require.main === module) {
  main();
}

module.exports = { checkAudit };
