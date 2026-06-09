import React, { useState, useCallback } from 'react'

// --- Types ---

type RecordType = 'A' | 'AAAA' | 'MX'

interface DNSAnswer {
  name: string
  type: number
  TTL: number
  data: string
}

interface DNSResponse {
  Status: number
  Answer?: DNSAnswer[]
}

interface LookupState {
  loading: boolean
  error: string | null
  records: DNSAnswer[]
  queried: boolean
}

// --- Constants ---

const RECORD_TYPE_MAP: Record<RecordType, number> = {
  A: 1,
  AAAA: 28,
  MX: 15,
}

const RECORD_TYPE_LABELS: RecordType[] = ['A', 'AAAA', 'MX']

// --- Helpers ---

function isValidDomain(domain: string): boolean {
  // Allow standard domain names, IDN, and localhost
  const trimmed = domain.trim()
  if (!trimmed) return false
  const pattern = /^(?=.{1,253}$)([a-zA-Z0-9\u0080-\uFFFF]([a-zA-Z0-9\u0080-\uFFFF-]*[a-zA-Z0-9\u0080-\uFFFF])?\.)+[a-zA-Z]{2,}$/
  return pattern.test(trimmed)
}

function formatTTL(ttl: number): string {
  if (ttl >= 3600) return `${Math.floor(ttl / 3600)}h ${Math.floor((ttl % 3600) / 60)}m`
  if (ttl >= 60) return `${Math.floor(ttl / 60)}m ${ttl % 60}s`
  return `${ttl}s`
}

function parseMXData(data: string): { priority: number; host: string } | null {
  const match = data.match(/^(\d+)\s+(.+)$/)
  if (!match) return null
  return { priority: parseInt(match[1], 10), host: match[2] }
}

// --- Component ---

const DNSLookup: React.FC = () => {
  const [domain, setDomain] = useState('')
  const [recordType, setRecordType] = useState<RecordType>('A')
  const [state, setState] = useState<LookupState>({
    loading: false,
    error: null,
    records: [],
    queried: false,
  })
  const [validationError, setValidationError] = useState<string | null>(null)

  const handleLookup = useCallback(async () => {
    const trimmedDomain = domain.trim()

    // Validate domain
    if (!trimmedDomain) {
      setValidationError('请输入域名')
      return
    }
    if (!isValidDomain(trimmedDomain)) {
      setValidationError('域名格式不正确，请输入有效的域名（如 example.com）')
      return
    }

    setValidationError(null)
    setState({ loading: true, error: null, records: [], queried: true })

    try {
      const typeNum = RECORD_TYPE_MAP[recordType]
      const url = `https://dns.google/resolve?name=${encodeURIComponent(trimmedDomain)}&type=${typeNum}`

      const response = await fetch(url, {
        headers: { Accept: 'application/dns-json' },
      })

      if (!response.ok) {
        throw new Error(`HTTP 错误: ${response.status} ${response.statusText}`)
      }

      const data: DNSResponse = await response.json()

      if (data.Status !== 0) {
        setState({
          loading: false,
          error: `DNS 查询失败 (状态码: ${data.Status})`,
          records: [],
          queried: true,
        })
        return
      }

      const answers = (data.Answer ?? []).filter((a) => a.type === typeNum)

      setState({
        loading: false,
        error: null,
        records: answers,
        queried: true,
      })
    } catch (err) {
      const message = err instanceof Error ? err.message : '未知网络错误'
      setState({
        loading: false,
        error: message,
        records: [],
        queried: true,
      })
    }
  }, [domain, recordType])

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !state.loading) {
      handleLookup()
    }
  }

  const handleDomainChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setDomain(e.target.value)
    if (validationError) setValidationError(null)
  }

  // --- Render ---

  return (
    <div style={styles.container}>
      <h1 style={styles.title}>🔍 DNS Lookup</h1>
      <p style={styles.subtitle}>使用 Google DNS 查询域名解析记录</p>

      {/* Input Section */}
      <div style={styles.form}>
        <div style={styles.inputRow}>
          <input
            type="text"
            value={domain}
            onChange={handleDomainChange}
            onKeyDown={handleKeyDown}
            placeholder="输入域名，如 example.com"
            style={{
              ...styles.input,
              borderColor: validationError ? '#e74c3c' : '#ddd',
            }}
          />
          <div style={styles.typeSelector}>
            {RECORD_TYPE_LABELS.map((type) => (
              <button
                key={type}
                onClick={() => setRecordType(type)}
                style={{
                  ...styles.typeButton,
                  backgroundColor: recordType === type ? '#3498db' : '#f0f0f0',
                  color: recordType === type ? '#fff' : '#333',
                }}
              >
                {type}
              </button>
            ))}
          </div>
          <button
            onClick={handleLookup}
            disabled={state.loading}
            style={{
              ...styles.lookupButton,
              opacity: state.loading ? 0.6 : 1,
              cursor: state.loading ? 'not-allowed' : 'pointer',
            }}
          >
            {state.loading ? '查询中...' : '查询'}
          </button>
        </div>

        {/* Validation Error */}
        {validationError && (
          <div style={styles.validationError}>⚠️ {validationError}</div>
        )}
      </div>

      {/* Results Section */}
      <div style={styles.results}>
        {/* Loading */}
        {state.loading && (
          <div style={styles.statusBox}>
            <div style={styles.spinner} />
            <span>正在查询 {domain.trim()} 的 {recordType} 记录...</span>
          </div>
        )}

        {/* Network Error */}
        {!state.loading && state.error && (
          <div style={styles.errorBox}>
            <strong>❌ 查询出错</strong>
            <p style={styles.errorText}>{state.error}</p>
            <p style={styles.errorHint}>请检查网络连接后重试</p>
          </div>
        )}

        {/* Empty Records */}
        {!state.loading && !state.error && state.queried && state.records.length === 0 && (
          <div style={styles.emptyBox}>
            <strong>📭 未找到记录</strong>
            <p>域名 <code style={styles.code}>{domain.trim()}</code> 没有 {recordType} 类型的解析记录</p>
          </div>
        )}

        {/* Results Table */}
        {!state.loading && !state.error && state.records.length > 0 && (
          <div>
            <div style={styles.resultHeader}>
              找到 <strong>{state.records.length}</strong> 条 {recordType} 记录
              — <code style={styles.code}>{domain.trim()}</code>
            </div>
            <div style={styles.tableWrapper}>
              <table style={styles.table}>
                <thead>
                  <tr>
                    <th style={styles.th}>#</th>
                    <th style={styles.th}>名称</th>
                    <th style={styles.th}>类型</th>
                    <th style={styles.th}>TTL</th>
                    {recordType === 'MX' && <th style={styles.th}>优先级</th>}
                    <th style={styles.th}>记录值</th>
                  </tr>
                </thead>
                <tbody>
                  {state.records.map((record, index) => {
                    const mx = recordType === 'MX' ? parseMXData(record.data) : null
                    return (
                      <tr key={index} style={index % 2 === 0 ? styles.trEven : styles.trOdd}>
                        <td style={styles.td}>{index + 1}</td>
                        <td style={styles.td}>{record.name}</td>
                        <td style={styles.td}>
                          <span style={styles.badge}>{recordType}</span>
                        </td>
                        <td style={styles.td}>{formatTTL(record.TTL)}</td>
                        {recordType === 'MX' && (
                          <td style={styles.td}>{mx ? mx.priority : '-'}</td>
                        )}
                        <td style={{ ...styles.td, fontFamily: 'monospace', fontWeight: 500 }}>
                          {recordType === 'MX' && mx ? mx.host : record.data}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

// --- Styles ---

const styles: Record<string, React.CSSProperties> = {
  container: {
    maxWidth: 800,
    margin: '40px auto',
    padding: '0 20px',
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    color: '#2c3e50',
  },
  title: {
    fontSize: 28,
    fontWeight: 700,
    marginBottom: 4,
  },
  subtitle: {
    color: '#7f8c8d',
    marginBottom: 24,
    fontSize: 14,
  },
  form: {
    marginBottom: 24,
  },
  inputRow: {
    display: 'flex',
    gap: 10,
    flexWrap: 'wrap' as const,
    alignItems: 'center',
  },
  input: {
    flex: '1 1 240px',
    padding: '10px 14px',
    fontSize: 15,
    border: '2px solid #ddd',
    borderRadius: 8,
    outline: 'none',
    transition: 'border-color 0.2s',
  },
  typeSelector: {
    display: 'flex',
    gap: 4,
    backgroundColor: '#f8f8f8',
    borderRadius: 8,
    padding: 3,
  },
  typeButton: {
    padding: '8px 16px',
    border: 'none',
    borderRadius: 6,
    fontSize: 13,
    fontWeight: 600,
    cursor: 'pointer',
    transition: 'all 0.2s',
  },
  lookupButton: {
    padding: '10px 24px',
    backgroundColor: '#2ecc71',
    color: '#fff',
    border: 'none',
    borderRadius: 8,
    fontSize: 15,
    fontWeight: 600,
    transition: 'background-color 0.2s',
  },
  validationError: {
    marginTop: 8,
    padding: '8px 12px',
    backgroundColor: '#fdf0ef',
    color: '#c0392b',
    borderRadius: 6,
    fontSize: 13,
  },
  results: {
    marginTop: 8,
  },
  statusBox: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    padding: '16px 20px',
    backgroundColor: '#eaf6ff',
    borderRadius: 10,
    fontSize: 14,
    color: '#2980b9',
  },
  spinner: {
    width: 20,
    height: 20,
    border: '3px solid #bde0fe',
    borderTop: '3px solid #2980b9',
    borderRadius: '50%',
    animation: 'spin 0.8s linear infinite',
  },
  errorBox: {
    padding: '16px 20px',
    backgroundColor: '#fdf0ef',
    borderRadius: 10,
    border: '1px solid #f5c6cb',
  },
  errorText: {
    margin: '8px 0 4px',
    color: '#c0392b',
    fontSize: 14,
  },
  errorHint: {
    margin: 0,
    color: '#95a5a6',
    fontSize: 12,
  },
  emptyBox: {
    padding: '20px',
    backgroundColor: '#fef9e7',
    borderRadius: 10,
    textAlign: 'center' as const,
    fontSize: 14,
    color: '#7f8c8d',
  },
  resultHeader: {
    marginBottom: 12,
    fontSize: 14,
    color: '#7f8c8d',
  },
  tableWrapper: {
    overflowX: 'auto' as const,
    borderRadius: 10,
    border: '1px solid #e0e0e0',
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse' as const,
    fontSize: 14,
  },
  th: {
    padding: '10px 14px',
    backgroundColor: '#f8f9fa',
    textAlign: 'left' as const,
    fontWeight: 600,
    fontSize: 12,
    textTransform: 'uppercase' as const,
    color: '#7f8c8d',
    borderBottom: '2px solid #e0e0e0',
  },
  td: {
    padding: '10px 14px',
    borderBottom: '1px solid #f0f0f0',
  },
  trEven: {
    backgroundColor: '#fff',
  },
  trOdd: {
    backgroundColor: '#fafbfc',
  },
  badge: {
    display: 'inline-block',
    padding: '2px 8px',
    backgroundColor: '#3498db',
    color: '#fff',
    borderRadius: 4,
    fontSize: 11,
    fontWeight: 700,
    letterSpacing: 0.5,
  },
  code: {
    backgroundColor: '#f0f0f0',
    padding: '2px 6px',
    borderRadius: 4,
    fontSize: 13,
    fontFamily: 'monospace',
  },
}

// Inject spinner animation via style tag
if (typeof document !== 'undefined') {
  const styleId = 'dns-lookup-spinner-style'
  if (!document.getElementById(styleId)) {
    const styleEl = document.createElement('style')
    styleEl.id = styleId
    styleEl.textContent = `
      @keyframes spin {
        0% { transform: rotate(0deg); }
        100% { transform: rotate(360deg); }
      }
    `
    document.head.appendChild(styleEl)
  }
}

export default DNSLookup
