import React, { useState, useCallback } from "react";

// --- Types ---

interface DNSAnswer {
  name: string;
  type: number;
  TTL: number;
  data: string;
}

interface DNSResponse {
  Status: number;
  Answer?: DNSAnswer[];
  Comment?: string;
}

interface RecordGroup {
  label: string;
  queryType: string;
  records: DNSAnswer[];
}

type QueryState = "idle" | "loading" | "success" | "error";

// --- Helpers ---

const DOMAIN_RE =
  /^(?!-)[A-Za-z0-9-]{1,63}(?<!-)(\.[A-Za-z0-9-]{1,63})*\.[A-Za-z]{2,}$/;

function isValidDomain(domain: string): boolean {
  return DOMAIN_RE.test(domain.trim());
}

const RECORD_TYPES = [
  { label: "A", queryType: "A" },
  { label: "AAAA", queryType: "AAAA" },
  { label: "MX", queryType: "MX" },
] as const;

async function fetchDNS(
  domain: string,
  type: string
): Promise<DNSAnswer[]> {
  const url = `https://dns.google/resolve?name=${encodeURIComponent(domain)}&type=${type}`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const data: DNSResponse = await res.json();
  return data.Answer ?? [];
}

// --- Styles ---

const styles: Record<string, React.CSSProperties> = {
  container: {
    maxWidth: 720,
    margin: "32px auto",
    fontFamily:
      '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
    color: "#1a1a1a",
  },
  title: {
    fontSize: 24,
    fontWeight: 600,
    marginBottom: 16,
  },
  form: {
    display: "flex",
    gap: 8,
    marginBottom: 20,
  },
  input: {
    flex: 1,
    padding: "8px 12px",
    fontSize: 15,
    border: "1px solid #ccc",
    borderRadius: 6,
    outline: "none",
  },
  inputError: {
    borderColor: "#e53e3e",
  },
  button: {
    padding: "8px 20px",
    fontSize: 15,
    fontWeight: 500,
    color: "#fff",
    backgroundColor: "#3182ce",
    border: "none",
    borderRadius: 6,
    cursor: "pointer",
  },
  buttonDisabled: {
    opacity: 0.6,
    cursor: "not-allowed",
  },
  validationMsg: {
    color: "#e53e3e",
    fontSize: 13,
    marginTop: -12,
    marginBottom: 12,
  },
  loading: {
    textAlign: "center" as const,
    padding: 24,
    color: "#718096",
    fontSize: 15,
  },
  errorBox: {
    padding: "12px 16px",
    background: "#fff5f5",
    border: "1px solid #feb2b2",
    borderRadius: 6,
    color: "#c53030",
    fontSize: 14,
    marginBottom: 16,
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: 600,
    marginBottom: 8,
    color: "#2d3748",
  },
  table: {
    width: "100%",
    borderCollapse: "collapse" as const,
    fontSize: 14,
  },
  th: {
    textAlign: "left" as const,
    padding: "8px 12px",
    backgroundColor: "#edf2f7",
    borderBottom: "2px solid #cbd5e0",
    fontWeight: 600,
  },
  td: {
    padding: "8px 12px",
    borderBottom: "1px solid #e2e8f0",
    wordBreak: "break-all" as const,
  },
  empty: {
    color: "#a0aec0",
    fontSize: 14,
    fontStyle: "italic" as const,
  },
};

// --- Component ---

const DNSLookup: React.FC = () => {
  const [domain, setDomain] = useState("");
  const [validationError, setValidationError] = useState("");
  const [state, setState] = useState<QueryState>("idle");
  const [errorMessage, setErrorMessage] = useState("");
  const [results, setResults] = useState<RecordGroup[]>([]);

  const handleLookup = useCallback(async () => {
    const trimmed = domain.trim();
    if (!trimmed) {
      setValidationError("请输入域名");
      return;
    }
    if (!isValidDomain(trimmed)) {
      setValidationError("域名格式不合法，请输入如 example.com 的域名");
      return;
    }

    setValidationError("");
    setState("loading");
    setErrorMessage("");
    setResults([]);

    try {
      const settled = await Promise.allSettled(
        RECORD_TYPES.map((rt) => fetchDNS(trimmed, rt.queryType))
      );

      const groups: RecordGroup[] = RECORD_TYPES.map((rt, i) => {
        const result = settled[i];
        return {
          label: rt.label,
          queryType: rt.queryType,
          records:
            result.status === "fulfilled" ? result.value : [],
        };
      });

      const allFailed = settled.every((r) => r.status === "rejected");
      if (allFailed) {
        const reason =
          settled[0].status === "rejected"
            ? (settled[0].reason as Error).message
            : "未知错误";
        setErrorMessage(`查询失败：${reason}`);
        setState("error");
        return;
      }

      setResults(groups);
      setState("success");
    } catch (err) {
      setErrorMessage(
        `网络错误：${err instanceof Error ? err.message : "请检查网络连接后重试"}`
      );
      setState("error");
    }
  }, [domain]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") handleLookup();
  };

  const totalRecords = results.reduce((s, g) => s + g.records.length, 0);

  return (
    <div style={styles.container}>
      <h2 style={styles.title}>DNS Lookup</h2>

      <div style={styles.form}>
        <input
          style={{
            ...styles.input,
            ...(validationError ? styles.inputError : {}),
          }}
          type="text"
          placeholder="输入域名，如 example.com"
          value={domain}
          onChange={(e) => {
            setDomain(e.target.value);
            if (validationError) setValidationError("");
          }}
          onKeyDown={handleKeyDown}
        />
        <button
          style={{
            ...styles.button,
            ...(state === "loading" ? styles.buttonDisabled : {}),
          }}
          disabled={state === "loading"}
          onClick={handleLookup}
        >
          {state === "loading" ? "查询中…" : "查询"}
        </button>
      </div>

      {validationError && (
        <p style={styles.validationMsg}>{validationError}</p>
      )}

      {state === "loading" && (
        <p style={styles.loading}>正在查询 DNS 记录…</p>
      )}

      {state === "error" && (
        <div style={styles.errorBox}>{errorMessage}</div>
      )}

      {state === "success" && totalRecords === 0 && (
        <p style={styles.empty}>未查询到任何 DNS 记录</p>
      )}

      {state === "success" &&
        results.map((group) => (
          <div key={group.label} style={styles.section}>
            <h3 style={styles.sectionTitle}>
              {group.label} 记录{" "}
              <span style={{ fontWeight: 400, color: "#a0aec0" }}>
                ({group.records.length})
              </span>
            </h3>
            {group.records.length === 0 ? (
              <p style={styles.empty}>无 {group.label} 记录</p>
            ) : (
              <table style={styles.table}>
                <thead>
                  <tr>
                    <th style={styles.th}>Name</th>
                    <th style={styles.th}>TTL</th>
                    <th style={styles.th}>Data</th>
                  </tr>
                </thead>
                <tbody>
                  {group.records.map((r, idx) => (
                    <tr key={idx}>
                      <td style={styles.td}>{r.name}</td>
                      <td style={styles.td}>{r.TTL}</td>
                      <td style={styles.td}>{r.data}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        ))}
    </div>
  );
};

export default DNSLookup;
