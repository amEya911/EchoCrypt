import React, { useState, useCallback } from 'react';
import FileUpload from './FileUpload.jsx';
import WaveformPreview from './WaveformPreview.jsx';
import { decodeAudio } from '../utils/api.js';

/**
 * DecodeTab — UI for extracting a hidden message from a WAV file.
 */
export default function DecodeTab() {
  const [file, setFile] = useState(null);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [usePassword, setUsePassword] = useState(false);
  const [bitsPerSample, setBitsPerSample] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [decodedMessage, setDecodedMessage] = useState(null);
  const [copied, setCopied] = useState(false);

  const handleFile = useCallback((f) => {
    setFile(f);
    setError(null);
    setDecodedMessage(null);
  }, []);

  const handleDecode = async () => {
    setError(null);
    setDecodedMessage(null);
    setLoading(true);

    try {
      const msg = await decodeAudio({
        file,
        password: usePassword ? password : '',
        bitsPerSample,
      });
      setDecodedMessage(msg);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async () => {
    if (!decodedMessage) return;
    try {
      await navigator.clipboard.writeText(decodedMessage);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback
      const textarea = document.createElement('textarea');
      textarea.value = decodedMessage;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const canDecode = file && !loading;

  const s = {
    section: {
      marginBottom: '20px',
    },
    label: {
      color: 'var(--text-dim)',
      fontSize: '0.6875rem',
      letterSpacing: '0.15em',
      marginBottom: '6px',
      textTransform: 'uppercase',
    },
    passwordRow: {
      display: 'flex',
      alignItems: 'center',
      gap: '8px',
      marginBottom: '16px',
    },
    toggleBtn: {
      background: 'transparent',
      border: '1px solid var(--border-color)',
      color: usePassword ? 'var(--accent-green)' : 'var(--text-dim)',
      fontFamily: 'var(--font-mono)',
      fontSize: '0.75rem',
      padding: '6px 12px',
      cursor: 'pointer',
      whiteSpace: 'nowrap',
      borderColor: usePassword ? 'var(--accent-green)' : 'var(--border-color)',
    },
    passwordInput: {
      flex: 1,
    },
    showHideBtn: {
      background: 'transparent',
      border: '1px solid var(--border-color)',
      color: 'var(--text-dim)',
      fontFamily: 'var(--font-mono)',
      fontSize: '0.6875rem',
      padding: '6px 10px',
      cursor: 'pointer',
    },
    segmentedControl: {
      display: 'flex',
      gap: '0px',
      marginBottom: '6px',
    },
    segmentBtn: (active) => ({
      flex: 1,
      background: active ? 'var(--accent-green)' : 'transparent',
      color: active ? 'var(--bg-primary)' : 'var(--accent-green-dim)',
      border: '1px solid var(--accent-green-dim)',
      borderRight: 'none',
      fontFamily: 'var(--font-mono)',
      fontSize: '0.75rem',
      padding: '8px 0',
      cursor: 'pointer',
      fontWeight: active ? '700' : '400',
    }),
    segmentBtnLast: (active) => ({
      flex: 1,
      background: active ? 'var(--accent-green)' : 'transparent',
      color: active ? 'var(--bg-primary)' : 'var(--accent-green-dim)',
      border: '1px solid var(--accent-green-dim)',
      fontFamily: 'var(--font-mono)',
      fontSize: '0.75rem',
      padding: '8px 0',
      cursor: 'pointer',
      fontWeight: active ? '700' : '400',
    }),
    warning: {
      color: 'var(--error-amber)',
      fontSize: '0.6875rem',
      opacity: 0.7,
    },
    decodeBtn: {
      width: '100%',
      background: 'transparent',
      border: '1px solid var(--accent-green)',
      color: 'var(--accent-green)',
      fontFamily: 'var(--font-mono)',
      fontSize: '0.875rem',
      padding: '14px 0',
      cursor: canDecode ? 'pointer' : 'not-allowed',
      letterSpacing: '0.1em',
      opacity: canDecode ? 1 : 0.4,
      animation: loading ? 'pulse 1.5s ease-in-out infinite' : 'none',
      marginBottom: '12px',
    },
    error: {
      color: 'var(--error-amber)',
      fontSize: '0.8125rem',
      marginBottom: '12px',
      padding: '10px 12px',
      background: 'rgba(255, 170, 0, 0.05)',
      border: '1px solid rgba(255, 170, 0, 0.2)',
    },
    resultContainer: {
      marginTop: '4px',
    },
    resultHeader: {
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: '6px',
    },
    copyBtn: {
      background: 'transparent',
      border: '1px solid var(--border-color)',
      color: copied ? 'var(--accent-green)' : 'var(--text-dim)',
      fontFamily: 'var(--font-mono)',
      fontSize: '0.6875rem',
      padding: '4px 10px',
      cursor: 'pointer',
      borderColor: copied ? 'var(--accent-green)' : 'var(--border-color)',
    },
    resultTextarea: {
      width: '100%',
      minHeight: '120px',
      background: 'var(--bg-input)',
      color: 'var(--accent-green)',
      border: '1px solid var(--border-color)',
      padding: '12px',
      fontFamily: 'var(--font-mono)',
      fontSize: '0.875rem',
      resize: 'vertical',
      lineHeight: '1.6',
    },
  };

  return (
    <div>
      {/* File Upload */}
      <FileUpload onFile={handleFile} label="DROP ENCODED WAV FILE HERE" accept=".wav" />

      {/* Waveform */}
      <WaveformPreview file={file} />

      {/* Password Row */}
      <div style={s.passwordRow}>
        <button
          style={s.toggleBtn}
          onClick={() => {
            setUsePassword(!usePassword);
            if (usePassword) setPassword('');
          }}
          id="decode-password-toggle"
        >
          {usePassword ? '[- PASSWORD]' : '[+ PASSWORD]'}
        </button>
        {usePassword && (
          <>
            <input
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="decryption password"
              style={s.passwordInput}
              id="decode-password-input"
            />
            <button
              style={s.showHideBtn}
              onClick={() => setShowPassword(!showPassword)}
              id="decode-password-show"
            >
              {showPassword ? 'HIDE' : 'SHOW'}
            </button>
          </>
        )}
      </div>

      {/* LSB Depth Segmented Control */}
      <div style={s.section}>
        <div style={s.label}>LSB DEPTH</div>
        <div style={s.segmentedControl}>
          {[1, 2, 3, 4].map((n, idx) => (
            <button
              key={n}
              style={idx === 3 ? s.segmentBtnLast(bitsPerSample === n) : s.segmentBtn(bitsPerSample === n)}
              onClick={() => setBitsPerSample(n)}
              id={`decode-depth-${n}`}
            >
              {n} bit{n > 1 ? 's' : ''}
            </button>
          ))}
        </div>
        <div style={s.warning}>⚠ must match the depth used during encoding</div>
      </div>

      {/* Decode Button */}
      <button
        style={s.decodeBtn}
        onClick={handleDecode}
        disabled={!canDecode}
        id="decode-button"
      >
        {loading ? 'DECODING...' : '[DECODE]'}
      </button>

      {/* Error Display */}
      {error && (
        <div style={s.error} id="decode-error">
          ERR: {error}
        </div>
      )}

      {/* Decoded Message */}
      {decodedMessage !== null && (
        <div style={s.resultContainer} id="decode-result">
          <div style={s.resultHeader}>
            <div style={s.label}>DECODED MESSAGE</div>
            <button style={s.copyBtn} onClick={handleCopy} id="decode-copy-btn">
              {copied ? '[COPIED]' : '[COPY]'}
            </button>
          </div>
          <textarea
            readOnly
            value={decodedMessage}
            style={s.resultTextarea}
            rows={6}
          />
        </div>
      )}
    </div>
  );
}
