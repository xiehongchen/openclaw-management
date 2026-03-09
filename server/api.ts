import { spawn } from 'node:child_process'
import { createServer } from 'node:http'

interface OpenClawStatus {
  overview: Record<string, string>
  channels: Array<{
    channel: string
    enabled: string
    state: string
    detail: string
  }>
  sessions: Array<{
    key: string
    kind: string
    age: string
    model: string
    tokens: string
  }>
  rawOutput: string
}

export function getOpenClawStatus(): Promise<string> {
  return new Promise((resolve, reject) => {
    const process = spawn('cmd.exe', ['/c', 'openclaw-cn', 'status'])
    
    let output = ''
    let error = ''
    
    process.stdout.on('data', (data) => {
      output += data.toString()
    })
    
    process.stderr.on('data', (data) => {
      error += data.toString()
    })
    
    process.on('close', (code) => {
      if (code === 0) {
        resolve(output)
      } else {
        reject(new Error(`Command failed with code ${code}: ${error}`))
      }
    })
  })
}

export function parseStatusOutput(output: string): OpenClawStatus {
  const lines = output.split('\n')
  const overview: Record<string, string> = {}
  const channels: Array<{
    channel: string
    enabled: string
    state: string
    detail: string
  }> = []
  const sessions: Array<{
    key: string
    kind: string
    age: string
    model: string
    tokens: string
  }> = []

  let section = ''
  for (const line of lines) {
    if (line.includes('Overview')) {
      section = 'overview'
    } else if (line.includes('Channels')) {
      section = 'channels'
    } else if (line.includes('Sessions')) {
      section = 'sessions'
    } else if (section === 'overview' && line.includes('│')) {
      const parts = line.split('│').filter(p => p.trim())
      if (parts.length === 2) {
        overview[parts[0].trim()] = parts[1].trim()
      }
    } else if (section === 'channels' && line.includes('│')) {
      const parts = line.split('│').filter(p => p.trim())
      if (parts.length === 4) {
        channels.push({
          channel: parts[0].trim(),
          enabled: parts[1].trim(),
          state: parts[2].trim(),
          detail: parts[3].trim()
        })
      }
    } else if (section === 'sessions' && line.includes('│')) {
      const parts = line.split('│').filter(p => p.trim())
      if (parts.length === 5) {
        sessions.push({
          key: parts[0].trim(),
          kind: parts[1].trim(),
          age: parts[2].trim(),
          model: parts[3].trim(),
          tokens: parts[4].trim()
        })
      }
    }
  }

  return {
    overview,
    channels,
    sessions,
    rawOutput: output
  }
}

export async function handleStatusRequest(req: any, res: any) {
  try {
    const output = await getOpenClawStatus()
    const status = parseStatusOutput(output)
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify(status))
  } catch (error) {
    res.writeHead(500, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ error: (error as Error).message }))
  }
}