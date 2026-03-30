import fs from 'node:fs/promises'
import path from 'node:path'

const ARCHIVE_DIR = '.claw-archive'

export async function archiveSession(claudeDir: string, sessionId: string, projectPath: string): Promise<void> {
  const archiveBase = path.join(claudeDir, ARCHIVE_DIR)

  // Move session-meta
  const metaSrc = path.join(claudeDir, 'usage-data', 'session-meta', `${sessionId}.json`)
  const metaDst = path.join(archiveBase, 'usage-data', 'session-meta', `${sessionId}.json`)
  await moveFile(metaSrc, metaDst)

  // Move facet
  const facetSrc = path.join(claudeDir, 'usage-data', 'facets', `${sessionId}.json`)
  const facetDst = path.join(archiveBase, 'usage-data', 'facets', `${sessionId}.json`)
  await moveFile(facetSrc, facetDst)

  // Move JSONL transcript
  const encoded = projectPath.replace(/[/.]/g, '-')
  const jsonlSrc = path.join(claudeDir, 'projects', encoded, `${sessionId}.jsonl`)
  const jsonlDst = path.join(archiveBase, 'projects', encoded, `${sessionId}.jsonl`)
  await moveFile(jsonlSrc, jsonlDst)
}

export async function restoreSession(claudeDir: string, sessionId: string, projectPath: string): Promise<void> {
  const archiveBase = path.join(claudeDir, ARCHIVE_DIR)

  const metaSrc = path.join(archiveBase, 'usage-data', 'session-meta', `${sessionId}.json`)
  const metaDst = path.join(claudeDir, 'usage-data', 'session-meta', `${sessionId}.json`)
  await moveFile(metaSrc, metaDst)

  const facetSrc = path.join(archiveBase, 'usage-data', 'facets', `${sessionId}.json`)
  const facetDst = path.join(claudeDir, 'usage-data', 'facets', `${sessionId}.json`)
  await moveFile(facetSrc, facetDst)

  const encoded = projectPath.replace(/[/.]/g, '-')
  const jsonlSrc = path.join(archiveBase, 'projects', encoded, `${sessionId}.jsonl`)
  const jsonlDst = path.join(claudeDir, 'projects', encoded, `${sessionId}.jsonl`)
  await moveFile(jsonlSrc, jsonlDst)
}

export async function listArchivedSessions(claudeDir: string): Promise<string[]> {
  const dir = path.join(claudeDir, ARCHIVE_DIR, 'usage-data', 'session-meta')
  const files = await fs.readdir(dir).catch(() => [])
  return files.filter(f => f.endsWith('.json')).map(f => f.replace('.json', ''))
}

export async function readArchivedSessionMeta(claudeDir: string, sessionId: string): Promise<{ project_path: string } | null> {
  const filePath = path.join(claudeDir, ARCHIVE_DIR, 'usage-data', 'session-meta', `${sessionId}.json`)
  try {
    const content = await fs.readFile(filePath, 'utf-8')
    return JSON.parse(content)
  } catch {
    return null
  }
}

async function moveFile(src: string, dst: string): Promise<void> {
  try {
    await fs.mkdir(path.dirname(dst), { recursive: true })
    await fs.rename(src, dst)
  } catch (err: any) {
    if (err.code !== 'ENOENT') throw err
    // File doesn't exist, skip silently
  }
}
