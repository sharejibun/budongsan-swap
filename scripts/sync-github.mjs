import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const OWNER = 'sharejibun'
const REPO = 'budongsan-swap'
const BRANCH = 'main'
const ROOT = process.cwd()

const IGNORE_DIRS = new Set(['.git', 'node_modules', 'dist', '.netlify'])
const IGNORE_FILES = new Set(['.env'])

function ghApi(endpoint, method = 'GET', payload = undefined) {
  const args = ['api', endpoint, '--method', method]
  if (payload !== undefined) {
    args.push('--input', '-')
  }
  const stdout = execFileSync('gh', args, {
    input: payload !== undefined ? JSON.stringify(payload) : undefined,
    encoding: 'utf8',
    maxBuffer: 20 * 1024 * 1024,
    shell: process.platform === 'win32',
  })
  return stdout.trim() ? JSON.parse(stdout) : null
}

function walkFiles(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    const st = statSync(full)
    if (st.isDirectory()) {
      if (IGNORE_DIRS.has(name)) continue
      walkFiles(full, out)
      continue
    }
    if (IGNORE_FILES.has(name) || name.startsWith('.env.') || name.endsWith('.log')) continue
    const rel = relative(ROOT, full).replace(/\\/g, '/')
    out.push({ rel, full })
  }
  return out
}

function ensureRepo() {
  try {
    return ghApi(`repos/${OWNER}/${REPO}`)
  } catch {
    console.log(`Creating private repository ${OWNER}/${REPO}...`)
    return ghApi('user/repos', 'POST', {
      name: REPO,
      description: '부동산 교환 채널 — 양방향 자동 매칭 · 30일 자동 만료 · Netlify Blobs 풀스택',
      private: true,
      auto_init: true,
    })
  }
}

function main() {
  ensureRepo()

  const ref = ghApi(`repos/${OWNER}/${REPO}/git/ref/heads/${BRANCH}`)
  const parentCommitSha = ref.object.sha

  const files = walkFiles(ROOT)
  console.log(`Syncing ${files.length} files to ${OWNER}/${REPO}@${BRANCH}...`)

  const treeEntries = files.map((file) => {
    const content = readFileSync(file.full).toString('base64')
    const blob = ghApi(`repos/${OWNER}/${REPO}/git/blobs`, 'POST', {
      content,
      encoding: 'base64',
    })
    return {
      path: file.rel,
      mode: '100644',
      type: 'blob',
      sha: blob.sha,
    }
  })

  const tree = ghApi(`repos/${OWNER}/${REPO}/git/trees`, 'POST', {
    tree: treeEntries,
  })

  const commit = ghApi(`repos/${OWNER}/${REPO}/git/commits`, 'POST', {
    message: 'feat: automated real estate exchange channel with matching, scheduled archive, and admin console',
    tree: tree.sha,
    parents: [parentCommitSha],
  })

  ghApi(`repos/${OWNER}/${REPO}/git/refs/heads/${BRANCH}`, 'PATCH', {
    sha: commit.sha,
    force: false,
  })

  console.log(`Synced cleanly: https://github.com/${OWNER}/${REPO} (${commit.sha})`)
}

main()
