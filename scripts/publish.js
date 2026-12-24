// Publishes every SDK to npm. Run by the npm-publish workflow.
//
//   node scripts/publish.js [--dry-run]
//
// A version that is already on npm is skipped, and one package failing doesn't
// stop the others, so a release that only partly worked can simply be run again.
const { execFileSync } = require('child_process');
const path = require('path');

const PACKAGES = ['aframe', 'babylonjs', 'playcanvas', 'r3f', 'threejs', 'threlte', 'web', 'wonderland'];

const root = path.join(__dirname, '..');
const dryRun = process.argv.includes('--dry-run');
const packages = PACKAGES.map(dir => {
  const { name, version } = require(path.join(root, dir, 'package.json'));
  return { dir, name, version };
});

// A release must match the versions it publishes
if (process.env.GITHUB_EVENT_NAME === 'release') {
  const tag = process.env.GITHUB_REF_NAME;
  const wrong = packages.filter(({ version }) => tag !== `v${version}`);
  if (wrong.length) {
    console.error(`The release is ${tag}, but these packages have another version:`);
    wrong.forEach(({ dir, version }) => console.error(`  ${dir}/package.json: ${version}`));
    process.exit(1);
  }
}

const isPublished = ({ name, version }) => {
  try {
    const found = execFileSync('npm', ['view', `${name}@${version}`, 'version'], { encoding: 'utf8', stdio: 'pipe' });
    return found.trim() !== '';
  } catch (e) {
    if (`${e.stderr}`.includes('E404')) return false;
    throw e;
  }
};

const results = packages.map(pkg => {
  const id = `${pkg.name}@${pkg.version}`;
  console.log(`\n== ${id}`);
  try {
    if (isPublished(pkg)) return `${id}: already on npm, skipped`;
    const args = ['publish', '--access', 'public'];
    // Keep prereleases such as 4.2.0-beta.1 from becoming the default install
    if (pkg.version.includes('-')) args.push('--tag', 'next');
    if (dryRun) args.push('--dry-run');
    execFileSync('npm', args, { cwd: path.join(root, pkg.dir), stdio: 'inherit' });
    return `${id}: ${dryRun ? 'dry run passed' : 'published'}`;
  } catch (e) {
    process.exitCode = 1;
    if (e.stderr) console.error(`${e.stderr}`);
    return `${id}: FAILED`;
  }
});

console.log(`\n${results.join('\n')}`);
