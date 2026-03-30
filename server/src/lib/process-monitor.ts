import { execSync } from 'node:child_process'
import fs from 'node:fs/promises'
import path from 'node:path'

export interface ActiveSession {
  pid: number
  sessionId: string | null
  projectPath: string | null
  command: string
  startedAt: string
  cwd?: string
}

export async function detectActiveSessions(claudeDir: string): Promise<ActiveSession[]> {
  try {
    // Find claude processes (the main CLI, not subprocesses)
    const output = execSync('ps aux | grep -E "claude" | grep -v grep | grep -v "claw-of-power"', {
      encoding: 'utf-8',
      timeout: 5000,
    }).trim()

    if (!output) return []

    const sessions: ActiveSession[] = []
    for (const line of output.split('\n')) {
      const parts = line.trim().split(/\s+/)
      const pid = parseInt(parts[1], 10)
      if (isNaN(pid)) continue

      const command = parts.slice(10).join(' ')

      // Try to find the session by checking recently modified JSONL files
      const sessionInfo = await findSessionForPid(claudeDir, pid)

      sessions.push({
        pid,
        sessionId: sessionInfo?.sessionId ?? null,
        projectPath: sessionInfo?.projectPath ?? null,
        command,
        startedAt: new Date().toISOString(),
        cwd: sessionInfo?.cwd,
      })
    }
    return sessions
  } catch {
    return []
  }
}

async function findSessionForPid(claudeDir: string, pid: number): Promise<{ sessionId: string; projectPath: string; cwd?: string } | null> {
  // Try lsof to find open JSONL files for this PID
  try {
    const output = execSync(`lsof -p ${pid} 2>/dev/null | grep '\\.jsonl'`, {
      encoding: 'utf-8',
      timeout: 3000,
    }).trim()

    if (output) {
      // Parse the JSONL file path
      const match = output.match(/\/\.claude\/projects\/([^/]+)\/([^/\s]+)\.jsonl/)
      if (match) {
        const encodedProject = match[1]
        const sessionId = match[2]
        return { sessionId, projectPath: encodedProject }
      }
    }
  } catch { /* lsof might fail */ }

  // Fallback: find most recently modified JSONL files
  try {
    const projectsDir = path.join(claudeDir, 'projects')
    const dirs = await fs.readdir(projectsDir).catch(() => [])
    let newest: { sessionId: string; projectPath: string; mtime: number } | null = null

    for (const dir of dirs) {
      const files = await fs.readdir(path.join(projectsDir, dir)).catch(() => [])
      for (const file of files) {
        if (!file.endsWith('.jsonl')) continue
        const stat = await fs.stat(path.join(projectsDir, dir, file))
        // Consider files modified in the last 30 seconds as potentially active
        if (Date.now() - stat.mtimeMs < 30000) {
          if (!newest || stat.mtimeMs > newest.mtime) {
            newest = {
              sessionId: file.replace('.jsonl', ''),
              projectPath: dir,
              mtime: stat.mtimeMs,
            }
          }
        }
      }
    }
    return newest
  } catch {
    return null
  }
}

export function killSession(pid: number): boolean {
  try {
    process.kill(pid, 'SIGTERM')
    return true
  } catch {
    return false
  }
}
