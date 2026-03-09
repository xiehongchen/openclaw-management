import { useState, useEffect } from 'react'
import reactLogo from './assets/react.svg'
import viteLogo from '/vite.svg'
import './App.css'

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

interface AgentEvent {
  type: string
  id: string
  parentId?: string
  timestamp: string
  message?: {
    role: string
    content: Array<{
      type: string
      text?: string
      thinking?: string
      thinkingSignature?: string
      toolCall?: {
        id: string
        name: string
        arguments: any
      }
    }>
    api?: string
    provider?: string
    model?: string
    usage?: {
      input: number
      output: number
      cacheRead: number
      cacheWrite: number
      totalTokens: number
      cost: {
        input: number
        output: number
        cacheRead: number
        cacheWrite: number
        total: number
      }
    }
    stopReason?: string
  }
  errorMessage?: string
  [key: string]: any
}

function App() {
  const [openclawStatus, setOpenclawStatus] = useState<OpenClawStatus | null>(null)
  const [loading, setLoading] = useState(false)
  const [logs, setLogs] = useState<string>('')
  const [logEntries, setLogEntries] = useState<Array<{time: string, level: string, agent: string, message: string}>>([])
  const [lastLogsTimestamp, setLastLogsTimestamp] = useState<string | null>(null)
  const [sessions, setSessions] = useState<string[]>([])
  const [selectedSession, setSelectedSession] = useState<string>('')
  const [sessionEvents, setSessionEvents] = useState<AgentEvent[]>([])
  const [loadingLogs, setLoadingLogs] = useState(false)
  const [loadingSessions, setLoadingSessions] = useState(false)
  const [loadingSessionEvents, setLoadingSessionEvents] = useState(false)
  const [activeTab, setActiveTab] = useState('status')

  const refreshStatus = async () => {
    setLoading(true)
    try {
      const response = await fetch('http://localhost:3001/api/status')
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`)
      }
      const status = await response.json()
      setOpenclawStatus(status)
    } catch (error) {
      console.error('Error getting OpenClaw status:', error)
    } finally {
      setLoading(false)
    }
  }

  const parseLogLine = (line: string) => {
    // 解析日志行，提取时间、级别、agent和消息
    // 匹配ISO格式时间戳的日志行
    const logPattern = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z)\s+(\w+)\s+(.*)$/
    const match = line.match(logPattern)
    if (match) {
      let agent = 'Unknown'
      let message = match[3]
      
      // 尝试从消息中提取agent信息
      // 匹配格式如 "plugins {\"subsystem\":\"plugins\"} feishu_task: "
      const agentPattern = /\{"subsystem":"([^"]+)"\}\s*([^:]+):/ 
      const agentMatch = message.match(agentPattern)
      if (agentMatch) {
        agent = agentMatch[2] || agentMatch[1] || 'Unknown'
        // 移除agent信息，只保留真正的消息内容
        message = message.replace(agentPattern, '').trim()
      }
      
      // 尝试其他格式，如 "agent: feishu_task "
      const agentPattern2 = /agent:\s*([^\s]+)/
      const agentMatch2 = message.match(agentPattern2)
      if (agentMatch2) {
        agent = agentMatch2[1]
        message = message.replace(agentPattern2, '').trim()
      }
      
      return {
        time: match[1],
        level: match[2].toUpperCase(),
        agent: agent,
        message: message
      }
    }
    return null
  }

  const refreshLogs = async (isInitialLoad = false) => {
    setLoadingLogs(true)
    try {
      let url = 'http://localhost:3001/api/logs'
      if (!isInitialLoad && lastLogsTimestamp) {
        url += `?since=${encodeURIComponent(lastLogsTimestamp)}`
      }
      const response = await fetch(url)
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`)
      }
      const data = await response.json()
      
      if (data.logs) {
        const lines = data.logs.trim().split('\n')
        // 过滤掉空行和非日志行
        const logLines = lines.filter(line => line && line.includes('Z') && (line.includes('info') || line.includes('warn') || line.includes('error') || line.includes('debug')))
        const newEntries = logLines.map(line => parseLogLine(line)).filter((entry): entry is {time: string, level: string, message: string} => entry !== null)
        
        if (isInitialLoad || !lastLogsTimestamp) {
          setLogEntries(newEntries.sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime()))
        } else if (newEntries.length > 0) {
          setLogEntries(prevEntries => {
            // 合并并去重
            const combined = [...prevEntries, ...newEntries]
            const uniqueEntries = combined.filter((entry, index, self) => 
              index === self.findIndex(e => e.time === entry.time && e.message === entry.message)
            )
            return uniqueEntries.sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime())
          })
        }
      }
      
      // 使用最后一条日志的时间作为下一次的since时间
      if (data.logs) {
        const lines = data.logs.trim().split('\n')
        const logLines = lines.filter(line => line && line.includes('Z') && (line.includes('info') || line.includes('warn') || line.includes('error') || line.includes('debug')))
        if (logLines.length > 0) {
          const lastLine = logLines[logLines.length - 1]
          const lastEntry = parseLogLine(lastLine)
          if (lastEntry) {
            setLastLogsTimestamp(lastEntry.time)
          }
        }
      }
    } catch (error) {
      console.error('Error getting OpenClaw logs:', error)
    } finally {
      setLoadingLogs(false)
    }
  }

  const refreshSessions = async () => {
    setLoadingSessions(true)
    try {
      const response = await fetch('http://localhost:3001/api/sessions')
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`)
      }
      const data = await response.json()
      setSessions(data.sessions)
    } catch (error) {
      console.error('Error getting OpenClaw sessions:', error)
    } finally {
      setLoadingSessions(false)
    }
  }

  const loadSessionEvents = async (filePath: string) => {
    setLoadingSessionEvents(true)
    try {
      const response = await fetch(`http://localhost:3001/api/session/${encodeURIComponent(filePath)}`)
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`)
      }
      const data = await response.json()
      setSessionEvents(data.events)
      setSelectedSession(filePath)
    } catch (error) {
      console.error('Error loading session events:', error)
    } finally {
      setLoadingSessionEvents(false)
    }
  }

  useEffect(() => {
    refreshStatus()
    refreshLogs(true) // Initial load with isInitialLoad=true
    refreshSessions()
    const interval = setInterval(refreshStatus, 30000) // Refresh every 30 seconds
    return () => clearInterval(interval)
  }, [])

  useEffect(() => {
    if (activeTab === 'logs') {
      const logsInterval = setInterval(refreshLogs, 5000) // Refresh logs every 5 seconds
      return () => clearInterval(logsInterval)
    }
  }, [activeTab])

  return (
    <div style={{ 
      margin: '0 auto', 
      padding: '2rem 16px', 
      boxSizing: 'border-box', 
      overflowX: 'hidden',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center'
    }}>
      <header style={{ textAlign: 'center', marginBottom: '2rem', width: '100%', maxWidth: '1200px' }}>
        <h1 style={{ fontSize: '2.5rem', marginBottom: '1rem' }}>OpenClaw Agent 状态监控</h1>
        <p style={{ fontSize: '1.1rem', color: '#666' }}>实时监控您的 OpenClaw  agents</p>
      </header>

      {/* Tab Navigation */}
      <div style={{ 
        display: 'flex', 
        gap: '1rem', 
        marginBottom: '2rem',
        borderBottom: '1px solid #e0e0e0',
        width: '100%',
        maxWidth: '1200px'
      }}>
        <button 
          onClick={() => setActiveTab('status')}
          style={{
            padding: '0.8rem 1.5rem',
            fontSize: '1rem',
            fontWeight: '600',
            backgroundColor: activeTab === 'status' ? '#646cff' : 'white',
            color: activeTab === 'status' ? 'white' : '#333',
            border: '1px solid #e0e0e0',
            borderRadius: '8px 8px 0 0',
            cursor: 'pointer',
            transition: 'all 0.3s ease'
          }}
        >
          状态
        </button>
        <button 
          onClick={() => setActiveTab('logs')}
          style={{
            padding: '0.8rem 1.5rem',
            fontSize: '1rem',
            fontWeight: '600',
            backgroundColor: activeTab === 'logs' ? '#646cff' : 'white',
            color: activeTab === 'logs' ? 'white' : '#333',
            border: '1px solid #e0e0e0',
            borderRadius: '8px 8px 0 0',
            cursor: 'pointer',
            transition: 'all 0.3s ease'
          }}
        >
          日志
        </button>
        <button 
          onClick={() => setActiveTab('sessions')}
          style={{
            padding: '0.8rem 1.5rem',
            fontSize: '1rem',
            fontWeight: '600',
            backgroundColor: activeTab === 'sessions' ? '#646cff' : 'white',
            color: activeTab === 'sessions' ? 'white' : '#333',
            border: '1px solid #e0e0e0',
            borderRadius: '8px 8px 0 0',
            cursor: 'pointer',
            transition: 'all 0.3s ease'
          }}
        >
          会话
        </button>
      </div>

      {/* Refresh Buttons */}
      <div style={{ marginBottom: '2rem', display: 'flex', gap: '1rem', justifyContent: 'center' }}>
        {activeTab === 'status' && (
          <button 
            onClick={refreshStatus} 
            disabled={loading}
            style={{
              padding: '0.8rem 1.5rem',
              fontSize: '1rem',
              fontWeight: '600',
              backgroundColor: '#646cff',
              color: 'white',
              border: 'none',
              borderRadius: '8px',
              cursor: loading ? 'not-allowed' : 'pointer',
              opacity: loading ? 0.7 : 1,
              transition: 'all 0.3s ease'
            }}
          >
            {loading ? '刷新中...' : '刷新状态'}
          </button>
        )}
        {activeTab === 'logs' && (
          <button 
            onClick={refreshLogs} 
            disabled={loadingLogs}
            style={{
              padding: '0.8rem 1.5rem',
              fontSize: '1rem',
              fontWeight: '600',
              backgroundColor: '#646cff',
              color: 'white',
              border: 'none',
              borderRadius: '8px',
              cursor: loadingLogs ? 'not-allowed' : 'pointer',
              opacity: loadingLogs ? 0.7 : 1,
              transition: 'all 0.3s ease'
            }}
          >
            {loadingLogs ? '刷新中...' : '刷新日志'}
          </button>
        )}
        {activeTab === 'sessions' && (
          <button 
            onClick={refreshSessions} 
            disabled={loadingSessions}
            style={{
              padding: '0.8rem 1.5rem',
              fontSize: '1rem',
              fontWeight: '600',
              backgroundColor: '#646cff',
              color: 'white',
              border: 'none',
              borderRadius: '8px',
              cursor: loadingSessions ? 'not-allowed' : 'pointer',
              opacity: loadingSessions ? 0.7 : 1,
              transition: 'all 0.3s ease'
            }}
          >
            {loadingSessions ? '刷新中...' : '刷新会话'}
          </button>
        )}
      </div>

      {/* Status Tab */}
      {activeTab === 'status' && (
        <>
          {openclawStatus && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem', width: '100%', maxWidth: '1200px' }}>
              {/* Overview Section */}
              <section style={{ backgroundColor: '#f8f9fa', padding: '1.5rem', borderRadius: '8px' }}>
                <h2 style={{ fontSize: '1.5rem', marginBottom: '1rem', color: '#333' }}>概览</h2>
                <div style={{ 
                  display: 'grid', 
                  gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', 
                  gap: '1rem'
                }}>
                  {Object.entries(openclawStatus.overview).map(([key, value]) => (
                    <div 
                      key={key} 
                      style={{
                        backgroundColor: 'white',
                        padding: '1rem',
                        borderRadius: '6px',
                        boxShadow: '0 2px 4px rgba(0,0,0,0.1)'
                      }}
                    >
                      <div style={{ fontWeight: '600', color: '#646cff', marginBottom: '0.5rem' }}>{key}</div>
                      <div style={{ color: '#333' }}>{value}</div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Channels Section */}
              <section style={{ backgroundColor: '#f8f9fa', padding: '1.5rem', borderRadius: '8px' }}>
                <h2 style={{ fontSize: '1.5rem', marginBottom: '1rem', color: '#333' }}>通道</h2>
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ 
                    width: '100%', 
                    borderCollapse: 'collapse',
                    backgroundColor: 'white',
                    borderRadius: '6px',
                    boxShadow: '0 2px 4px rgba(0,0,0,0.1)'
                  }}>
                    <thead>
                      <tr style={{ backgroundColor: '#f0f0f0' }}>
                        <th style={{ padding: '1rem', textAlign: 'left', borderBottom: '2px solid #ddd' }}>通道</th>
                        <th style={{ padding: '1rem', textAlign: 'left', borderBottom: '2px solid #ddd' }}>已启用</th>
                        <th style={{ padding: '1rem', textAlign: 'left', borderBottom: '2px solid #ddd' }}>状态</th>
                        <th style={{ padding: '1rem', textAlign: 'left', borderBottom: '2px solid #ddd' }}>详情</th>
                      </tr>
                    </thead>
                    <tbody>
                      {openclawStatus.channels.map((channel, index) => (
                        <tr key={index} style={{ 
                          borderBottom: '1px solid #eee',
                          transition: 'background-color 0.2s ease'
                        }} onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#f9f9f9'}
                           onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'white'}>
                          <td style={{ padding: '1rem' }}>{channel.channel}</td>
                          <td style={{ padding: '1rem' }}>
                            <span style={{
                              padding: '0.3rem 0.8rem',
                              borderRadius: '12px',
                              fontSize: '0.8rem',
                              fontWeight: '600',
                              backgroundColor: channel.enabled === 'ON' ? '#d4edda' : '#f8d7da',
                              color: channel.enabled === 'ON' ? '#155724' : '#721c24'
                            }}>
                              {channel.enabled}
                            </span>
                          </td>
                          <td style={{ padding: '1rem' }}>
                            <span style={{
                              padding: '0.3rem 0.8rem',
                              borderRadius: '12px',
                              fontSize: '0.8rem',
                              fontWeight: '600',
                              backgroundColor: channel.state === 'OK' ? '#d4edda' : '#fff3cd',
                              color: channel.state === 'OK' ? '#155724' : '#856404'
                            }}>
                              {channel.state}
                            </span>
                          </td>
                          <td style={{ padding: '1rem' }}>{channel.detail}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Sessions Section */}
              <section style={{ backgroundColor: '#f8f9fa', padding: '1.5rem', borderRadius: '8px' }}>
                <h2 style={{ fontSize: '1.5rem', marginBottom: '1rem', color: '#333' }}>会话</h2>
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ 
                    width: '100%', 
                    borderCollapse: 'collapse',
                    backgroundColor: 'white',
                    borderRadius: '6px',
                    boxShadow: '0 2px 4px rgba(0,0,0,0.1)'
                  }}>
                    <thead>
                      <tr style={{ backgroundColor: '#f0f0f0' }}>
                        <th style={{ padding: '1rem', textAlign: 'left', borderBottom: '2px solid #ddd' }}>Key</th>
                        <th style={{ padding: '1rem', textAlign: 'left', borderBottom: '2px solid #ddd' }}>类型</th>
                        <th style={{ padding: '1rem', textAlign: 'left', borderBottom: '2px solid #ddd' }}>时长</th>
                        <th style={{ padding: '1rem', textAlign: 'left', borderBottom: '2px solid #ddd' }}>模型</th>
                        <th style={{ padding: '1rem', textAlign: 'left', borderBottom: '2px solid #ddd' }}>Tokens</th>
                      </tr>
                    </thead>
                    <tbody>
                      {openclawStatus.sessions.map((session, index) => (
                        <tr key={index} style={{ 
                          borderBottom: '1px solid #eee',
                          transition: 'background-color 0.2s ease'
                        }} onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#f9f9f9'}
                           onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'white'}>
                          <td style={{ padding: '1rem', fontFamily: 'monospace', fontSize: '0.9rem' }}>{session.key}</td>
                          <td style={{ padding: '1rem' }}>
                            <span style={{
                              padding: '0.3rem 0.8rem',
                              borderRadius: '12px',
                              fontSize: '0.8rem',
                              fontWeight: '600',
                              backgroundColor: '#e3f2fd',
                              color: '#1565c0'
                            }}>
                              {session.kind}
                            </span>
                          </td>
                          <td style={{ padding: '1rem' }}>{session.age}</td>
                          <td style={{ padding: '1rem' }}>{session.model}</td>
                          <td style={{ padding: '1rem' }}>{session.tokens.split('/')[0]}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}

          {!openclawStatus && (
            <div style={{ 
              textAlign: 'center', 
              padding: '4rem',
              backgroundColor: '#f8f9fa',
              borderRadius: '8px',
              marginTop: '2rem'
            }}>
              <p style={{ fontSize: '1.2rem', color: '#666' }}>Loading OpenClaw status...</p>
            </div>
          )}
        </>
      )}

      {/* Logs Tab */}
      {activeTab === 'logs' && (
        <section style={{ backgroundColor: '#f8f9fa', padding: '1.5rem', borderRadius: '8px', width: '100%', maxWidth: '1200px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <h2 style={{ fontSize: '1.5rem', margin: 0, color: '#333' }}>Agent 日志</h2>
            {loadingLogs && (
              <span style={{ fontSize: '0.9rem', color: '#646cff' }}>加载中...</span>
            )}
          </div>
          <div style={{ 
            overflowX: 'auto', 
            width: '100%',
            maxHeight: '600px',
            overflowY: 'auto',
            boxSizing: 'border-box'
          }}>
            <table style={{ 
              width: '100%', 
              minWidth: '100%',
              borderCollapse: 'collapse',
              backgroundColor: 'white',
              borderRadius: '6px',
              boxShadow: '0 2px 4px rgba(0,0,0,0.1)'
            }}>
              <thead>
                <tr style={{ backgroundColor: '#f0f0f0' }}>
                  <th style={{ padding: '1rem', textAlign: 'left', borderBottom: '2px solid #ddd', width: '18%', whiteSpace: 'nowrap' }}>本地时间</th>
                  <th style={{ padding: '1rem', textAlign: 'left', borderBottom: '2px solid #ddd', width: '20%', whiteSpace: 'nowrap' }}>原始时间</th>
                  <th style={{ padding: '1rem', textAlign: 'left', borderBottom: '2px solid #ddd', width: '200px', whiteSpace: 'nowrap' }}>Agent</th>
                  <th style={{ padding: '1rem', textAlign: 'left', borderBottom: '2px solid #ddd', width: '8%', whiteSpace: 'nowrap' }}>级别</th>
                  <th style={{ padding: '1rem', textAlign: 'left', borderBottom: '2px solid #ddd', flex: 1 }}>消息</th>
                </tr>
              </thead>
              <tbody>
                {logEntries.length > 0 ? (
                  logEntries.map((entry, index) => (
                    <tr key={index} style={{ 
                      borderBottom: '1px solid #eee',
                      transition: 'background-color 0.2s ease'
                    }} onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#f9f9f9'}
                       onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'white'}>
                      <td style={{ padding: '1rem', fontFamily: 'monospace', fontSize: '0.9rem', wordBreak: 'keep-all', width: '18%' }}>
                        {new Date(entry.time).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })}
                      </td>
                      <td style={{ padding: '1rem', fontFamily: 'monospace', fontSize: '0.8rem', color: '#666', wordBreak: 'keep-all', width: '20%' }}>
                        {entry.time}
                      </td>
                      <td style={{ padding: '1rem', width: '200px', whiteSpace: 'nowrap' }}>
                        <span style={{
                          padding: '0.3rem 0.8rem',
                          borderRadius: '12px',
                          fontSize: '0.8rem',
                          fontWeight: '600',
                          backgroundColor: '#e3f2fd',
                          color: '#1565c0',
                          maxWidth: '100%',
                          display: 'inline-block',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis'
                        }}>
                          {entry.agent}
                        </span>
                      </td>
                      <td style={{ padding: '1rem', width: '8%', whiteSpace: 'nowrap' }}>
                        <span style={{
                          padding: '0.3rem 0.8rem',
                          borderRadius: '12px',
                          fontSize: '0.8rem',
                          fontWeight: '600',
                          backgroundColor: entry.level === 'ERROR' ? '#f8d7da' : 
                                         entry.level === 'WARN' ? '#fff3cd' : 
                                         entry.level === 'INFO' ? '#d4edda' : '#e3f2fd',
                          color: entry.level === 'ERROR' ? '#721c24' : 
                                entry.level === 'WARN' ? '#856404' : 
                                entry.level === 'INFO' ? '#155724' : '#1565c0'
                        }}>
                          {entry.level}
                        </span>
                      </td>
                      <td style={{ padding: '1rem', fontFamily: 'monospace', fontSize: '0.9rem', wordBreak: 'break-all', flex: 1 }}>{entry.message}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={5} style={{ padding: '2rem', textAlign: 'center', color: '#666' }}>暂无日志</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Sessions Tab */}
      {activeTab === 'sessions' && (
        <section style={{ backgroundColor: '#f8f9fa', padding: '1.5rem', borderRadius: '8px', width: '100%', maxWidth: '1200px' }}>
          <h2 style={{ fontSize: '1.5rem', marginBottom: '1rem', color: '#333' }}>Agent 会话</h2>
          {loadingSessions ? (
            <div style={{ textAlign: 'center', padding: '2rem' }}>
              <p style={{ fontSize: '1.2rem', color: '#666' }}>加载会话中...</p>
            </div>
          ) : (
            <div style={{ display: 'flex', gap: '1rem', height: '600px' }}>
              {/* Session List */}
              <div style={{ 
                flex: 1, 
                backgroundColor: 'white',
                padding: '1rem',
                borderRadius: '6px',
                boxShadow: '0 2px 4px rgba(0,0,0,0.1)',
                overflowY: 'auto'
              }}>
                <h3 style={{ marginBottom: '1rem', color: '#333' }}>会话文件</h3>
                {sessions.length > 0 ? (
                  <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                    {sessions.map((session, index) => (
                      <li key={index} style={{ marginBottom: '0.5rem' }}>
                        <button 
                          onClick={() => loadSessionEvents(session)}
                          style={{
                            width: '100%',
                            padding: '0.8rem',
                            textAlign: 'left',
                            backgroundColor: selectedSession === session ? '#e3f2fd' : 'white',
                            border: selectedSession === session ? '1px solid #646cff' : '1px solid #e0e0e0',
                            borderRadius: '6px',
                            cursor: 'pointer',
                            transition: 'all 0.3s ease',
                            fontSize: '0.9rem',
                            fontFamily: 'monospace'
                          }}
                        >
                          {session.split('\\').pop()}
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p style={{ color: '#666' }}>暂无会话</p>
                )}
              </div>

              {/* Session Events */}
              <div style={{ 
                flex: 2, 
                backgroundColor: 'white',
                padding: '1rem',
                borderRadius: '6px',
                boxShadow: '0 2px 4px rgba(0,0,0,0.1)',
                overflowY: 'auto'
              }}>
                <h3 style={{ marginBottom: '1rem', color: '#333' }}>会话事件</h3>
                {loadingSessionEvents ? (
                  <div style={{ textAlign: 'center', padding: '2rem' }}>
                    <p style={{ fontSize: '1.2rem', color: '#666' }}>加载会话事件中...</p>
                  </div>
                ) : sessionEvents.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    {sessionEvents.map((event, index) => (
                      <div key={index} style={{ 
                        padding: '1rem',
                        border: '1px solid #e0e0e0',
                        borderRadius: '6px',
                        backgroundColor: event.type === 'message' ? '#f9f9f9' : 'white'
                      }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                          <span style={{ fontWeight: '600', color: '#646cff' }}>{event.type}</span>
                          <span style={{ fontSize: '0.8rem', color: '#666' }}>{new Date(event.timestamp).toLocaleString('zh-CN')}</span>
                        </div>
                        
                        {event.message && (
                          <div style={{ marginLeft: '1rem' }}>
                            <div style={{ fontWeight: '600', marginBottom: '0.5rem' }}>角色: {event.message.role}</div>
                            {event.message.content && event.message.content.map((content, contentIndex) => (
                              <div key={contentIndex} style={{ marginBottom: '0.5rem' }}>
                                {content.type === 'thinking' && (
                                  <div style={{ 
                                    backgroundColor: '#f0f8ff', 
                                    padding: '0.8rem', 
                                    borderRadius: '6px',
                                    borderLeft: '4px solid #646cff'
                                  }}>
                                    <div style={{ fontWeight: '600', marginBottom: '0.5rem' }}>思考:</div>
                                    <div>{content.thinking}</div>
                                  </div>
                                )}
                                {content.type === 'text' && (
                                  <div style={{ 
                                    backgroundColor: '#f8f8f8', 
                                    padding: '0.8rem', 
                                    borderRadius: '6px'
                                  }}>
                                    <div style={{ fontWeight: '600', marginBottom: '0.5rem' }}>文本:</div>
                                    <div>{content.text}</div>
                                  </div>
                                )}
                                {content.type === 'toolCall' && (
                                  <div style={{ 
                                    backgroundColor: '#f0fff4', 
                                    padding: '0.8rem', 
                                    borderRadius: '6px',
                                    borderLeft: '4px solid #4caf50'
                                  }}>
                                    <div style={{ fontWeight: '600', marginBottom: '0.5rem' }}>工具调用: {content.toolCall?.name}</div>
                                    <div style={{ fontFamily: 'monospace', fontSize: '0.8rem' }}>
                                      {JSON.stringify(content.toolCall?.arguments, null, 2)}
                                    </div>
                                  </div>
                                )}
                              </div>
                            ))}
                            {event.message.usage && (
                              <div style={{ 
                                marginTop: '0.5rem',
                                padding: '0.5rem',
                                backgroundColor: '#fff8e1',
                                borderRadius: '4px',
                                fontSize: '0.8rem'
                              }}>
                                <div>Tokens: {event.message.usage.totalTokens} (输入: {event.message.usage.input}, 输出: {event.message.usage.output})</div>
                              </div>
                            )}
                          </div>
                        )}
                        {event.errorMessage && (
                          <div style={{ 
                            marginTop: '0.5rem',
                            padding: '0.8rem',
                            backgroundColor: '#ffebee',
                            borderRadius: '6px',
                            borderLeft: '4px solid #f44336'
                          }}>
                            <div style={{ fontWeight: '600', marginBottom: '0.5rem' }}>错误:</div>
                            <div>{event.errorMessage}</div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p style={{ color: '#666' }}>选择一个会话以查看事件</p>
                )}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  )
}

export default App
