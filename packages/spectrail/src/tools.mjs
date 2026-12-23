// The AI tools that OpenSpec can set up. The list is here because `init` checks
// the answer before OpenSpec is installed.

// OpenSpec id -> the folder of the tool. From OpenSpec 1.14.3 and 2.4.2.
const FOLDERS = {
  agents: '.agents',
  'amazon-q': '.amazonq',
  amp: '.agents',
  antigravity: '.agents',
  atomcode: '.atomcode',
  auggie: '.augment',
  bob: '.bob',
  claude: '.claude',
  cline: '.cline',
  codeartsagent: '.codeartsdoer',
  codeassistant: '.codeassistant',
  codebuddy: '.codebuddy',
  codestudio: '.codestudio',
  codex: '.codex',
  'command-code': '.commandcode',
  continue: '.continue',
  costrict: '.cospec',
  crush: '.crush',
  cursor: '.cursor',
  devin: '.devin',
  dsh: '.dsh',
  easycode: '.easycode',
  factory: '.factory',
  forgecode: '.forge',
  gemini: '.gemini',
  gigacode: '.gigacode',
  'github-copilot': '.github',
  grok: '.grok',
  gsd: '.agents',
  hermes: '.hermes',
  iflow: '.iflow',
  junie: '.junie',
  kilocode: '.kilocode',
  kimi: '.kimi-code',
  kiro: '.kiro',
  lingma: '.lingma',
  'minimax-code': '.minimax',
  'oh-my-pi': '.omp',
  opencode: '.opencode',
  pi: '.pi',
  qoder: '.qoder',
  qwen: '.qwen',
  roocode: '.roo',
  rovodev: '.rovodev',
  trae: '.trae',
  veai: '.veai',
  vibe: '.vibe',
  warp: '.warp',
  zcode: '.zcode',
  zed: '.agents',
};

// OpenSpec 1 writes the skills of MiniMax Code to the home folder, and `init`
// must not write there. OpenSpec 2 does not have Amazon Q.
const NOT_IN = { 1: ['minimax-code'], 2: ['amazon-q'] };

// More folders of a tool: where it has its commands, or where an older version had its files.
const MORE_FOLDERS = {
  antigravity: ['.agent'],
  cline: ['.clinerules'],
  codex: ['.agents'],
  devin: ['.windsurf'],
  kilocode: ['.kilo'],
  kimi: ['.kimi'],
};

/** toolFolders() -> the folders of all tools: OpenSpec cleans up in each of them. */
export const toolFolders = () => [...new Set([...Object.values(FOLDERS), ...Object.values(MORE_FOLDERS).flat()])];

/** commandFolders(tool) -> where OpenSpec puts the commands of the tool. Only Antigravity has some in `.agents`.
 * @param {string} tool */
export const commandFolders = (tool) => (
  [toolFolder(tool), ...(MORE_FOLDERS[tool] ?? [])].filter((dir) => dir !== '.agents' || tool === 'antigravity'));

/** writtenFolders(tool, major) -> where OpenSpec writes for the tool. OpenSpec 2 has the skills of
 * all tools in `.agents`, and Codex reads them there in both versions.
 * @param {string} tool @param {1|2} major */
export const writtenFolders = (tool, major) => (
  tool === 'codex' ? ['.agents'] : [...new Set([...(major === 2 ? ['.agents'] : []), toolFolder(tool)])]);

/** The choices on the screen. */
export const TOOL_CHOICES = [
  { value: 'claude', label: 'Claude Code' },
  { value: 'codex', label: 'Codex' },
  { value: 'cursor', label: 'Cursor' },
  { value: 'github-copilot', label: 'GitHub Copilot' },
  { value: 'gemini', label: 'Gemini CLI' },
  { value: 'agents', label: 'Other' },
];

/** toolFolder(tool) -> the folder of the tool in a project. @param {string} tool @returns {string} */
export const toolFolder = (tool) => FOLDERS[tool] ?? `.${tool}`;

/**
 * toolProblem(tool, major) -> a message when this OpenSpec cannot set up the tool, or null.
 * @param {string} tool
 * @param {1|2} major
 */
export function toolProblem(tool, major) {
  const ids = Object.keys(FOLDERS).filter((id) => !NOT_IN[major].includes(id));
  if (ids.includes(tool)) return null;
  return `Spectrail cannot set up the AI tool "${tool}" with OpenSpec ${major}. Use one of: ${ids.join(', ')}`;
}
