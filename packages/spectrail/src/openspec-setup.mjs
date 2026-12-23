// Decides how `spectrail init` sets up OpenSpec. It reads and writes nothing.

// The version that a project without OpenSpec gets.
const NEW_RANGE = '^2.4.2';
// The oldest version that Spectrail works with.
const OLDEST = '1.14.0';
// The lowest Node version for each major version of OpenSpec.
const NODE_NEEDED = { 1: '22.19.0', 2: '22.20.0' };
// From this version, `openspec init` has `--scope`.
const SCOPE_SINCE = '2.1.0';

// parts(version) -> [major, minor, patch] as numbers. A prerelease counts as its release.
const parts = (version) => String(version).replace(/^v/, '').split('-')[0].split('.').map(Number);

// older(a, b) -> true when version a is before version b.
function older(a, b) {
  const x = parts(a);
  const y = parts(b);
  const i = [0, 1, 2].find((n) => x[n] !== y[n]);
  return i !== undefined && x[i] < y[i];
}

// ruleMajor(version) -> the major version whose rules apply. 3 and newer count as 2.
/** @returns {1|2} */
const ruleMajor = (version) => (parts(version)[0] >= 2 ? 2 : 1);

/**
 * openspecTarget(found) -> which OpenSpec the project gets.
 * `range` is the version to install, or null to keep the copy of the project.
 * @param {import('./detect.mjs').Found['openspec']} found
 * @returns {{ major: 1|2, range: string|null, tooOld: boolean }}
 */
export function openspecTarget({ dir, version, installed, legacyCommands }) {
  if (installed) return { major: ruleMajor(version), range: null, tooOld: older(version, OLDEST) };
  // A new project does not depend on what is on the PATH.
  if (!dir) return { major: 2, range: NEW_RANGE, tooOld: false };
  // The project uses the CLI on the PATH: it keeps that major version.
  if (version) return { major: ruleMajor(version), range: `^${version}`, tooOld: older(version, OLDEST) };
  // The `/opsx:*` commands come from OpenSpec 1.
  if (legacyCommands) return { major: 1, range: `^${OLDEST}`, tooOld: false };
  return { major: 2, range: NEW_RANGE, tooOld: false };
}

/**
 * nodeProblem(nodeVersion, major) -> a message when Node is too old for this OpenSpec, or null.
 * @param {string} nodeVersion
 * @param {1|2} major
 */
export function nodeProblem(nodeVersion, major) {
  const needed = NODE_NEEDED[major];
  if (!older(nodeVersion, needed)) return null;
  return `Node ${nodeVersion} is too old for OpenSpec ${major}: it needs Node ${needed} or newer. `
    + 'Get it from https://nodejs.org';
}

/**
 * openspecInitArgs({ tool, version }) -> the arguments for `openspec`, to set up one AI tool
 * in the current folder without questions.
 * @param {{ tool: string, version: string }} options `version`: the OpenSpec that runs
 */
export function openspecInitArgs({ tool, version }) {
  // The default scope of OpenSpec 2 writes to the home folder.
  const scope = older(version, SCOPE_SINCE) ? [] : ['--scope', 'project'];
  return ['init', '--tools', tool, '--no-animation', ...scope, '.'];
}
