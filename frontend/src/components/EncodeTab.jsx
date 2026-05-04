import React, { useState, useEffect, useCallback } from 'react';
import FileUpload from './FileUpload.jsx';
import AudioRecorder from './AudioRecorder.jsx';
import WaveformPreview from './WaveformPreview.jsx';
import { encodeAudio } from '../utils/api.js';

/**
 * Parse WAV header to extract sample count for capacity calculation.
 * Properly scans for the 'data' chunk instead of assuming fixed offsets.
 *
 * @param {File} file
 * @returns {Promise<number|null>} Total number of samples, or null if parsing fails
 */
async function parseWavHeader(file) {
  try {
    // Read enough bytes to find data chunk (may be past offset 44 due to extra sub-chunks)
    const headerSize = Math.min(file.size, 4096);
    const headerBytes = await file.slice(0, headerSize).arrayBuffer();
    const view = new DataView(headerBytes);

    // Check RIFF header
    const riff = String.fromCharCode(view.getUint8(0), view.getUint8(1), view.getUint8(2), view.getUint8(3));
    if (riff !== 'RIFF') return null;

    // Check WAVE format
    const wav = String.fromCharCode(view.getUint8(8), view.getUint8(9), view.getUint8(10), view.getUint8(11));
    if (wav !== 'WAVE') return null;

    // Walk through sub-chunks to find 'fmt ' and 'data'
    let numChannels = 0;
    let bitsPerSample = 0;
    let dataChunkSize = 0;
    let offset = 12; // Start after RIFF header (12 bytes)

    while (offset < headerSize - 8) {
      const chunkId = String.fromCharCode(
        view.getUint8(offset), view.getUint8(offset + 1),
        view.getUint8(offset + 2), view.getUint8(offset + 3)
      );
      const chunkSize = view.getUint32(offset + 4, true);

      if (chunkId === 'fmt ') {
        // numChannels is at offset+10 (2 bytes into fmt data after 8-byte chunk header)
        numChannels = view.getUint16(offset + 10, true);
        // bitsPerSample is at offset+22 (14 bytes into fmt data)
        bitsPerSample = view.getUint16(offset + 22, true);
      } else if (chunkId === 'data') {
        dataChunkSize = chunkSize;
        break;
      }

      // Move to next chunk: 8-byte header + chunkSize (padded to even boundary)
      offset += 8 + chunkSize;
      if (chunkSize % 2 !== 0) offset++;
    }

    if (bitsPerSample === 0 || numChannels === 0 || dataChunkSize === 0) return null;

    const bytesPerSample = bitsPerSample / 8;
    const totalSamples = Math.floor(dataChunkSize / bytesPerSample);
    return totalSamples;
  } catch {
    return null;
  }
}

/**
 * EncodeTab — UI for encoding a secret message into a WAV file.
 */
export default function EncodeTab() {
  const [file, setFile] = useState(null);
  const [message, setMessage] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [usePassword, setUsePassword] = useState(false);
  const [bitsPerSample, setBitsPerSample] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [successFilename, setSuccessFilename] = useState(null);
  const [nSamples, setNSamples] = useState(null);
  const [inputMode, setInputMode] = useState('upload'); // 'upload' | 'record'

  // Parse WAV header when file changes
  useEffect(() => {
    if (!file) {
      setNSamples(null);
      return;
    }
    parseWavHeader(file).then(setNSamples);
  }, [file]);

  // Reset states on file change
  const handleFile = useCallback((f) => {
    setFile(f);
    setError(null);
    setSuccessFilename(null);
  }, []);

  // Calculate capacity
  const getCapacity = useCallback(() => {
    if (nSamples === null) return null;
    const totalBits = nSamples * bitsPerSample;
    const headerBits = 32;
    let availableBytes = Math.floor((totalBits - headerBits) / 8);
    if (usePassword) {
      availableBytes -= 48; // AES overhead
    }
    return Math.max(0, availableBytes);
  }, [nSamples, bitsPerSample, usePassword]);

  const capacity = getCapacity();
  const messageBytes = new TextEncoder().encode(message).length;
  const capacityUsedPercent = capacity ? Math.min(100, (messageBytes / capacity) * 100) : 0;
  const isOverCapacity = capacity !== null && messageBytes > capacity;
  const isNearCapacity = capacityUsedPercent > 80;

  const handleEncode = async () => {
    setError(null);
    setSuccessFilename(null);
    setLoading(true);

    try {
      const { filename } = await encodeAudio({
        file,
        message,
        password: usePassword ? password : '',
        bitsPerSample,
      });
      setSuccessFilename(filename);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const canEncode = file && message.trim() && !loading && !isOverCapacity;

  // Styles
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
    capacityBar: {
      container: {
        marginBottom: '16px',
      },
      barOuter: {
        width: '100%',
        height: '6px',
        background: 'var(--bg-input)',
        border: '1px solid var(--border-color)',
        marginBottom: '6px',
        overflow: 'hidden',
      },
      barInner: {
        height: '100%',
        background: isNearCapacity ? 'var(--error-amber)' : 'var(--accent-green)',
        width: `${Math.min(100, capacityUsedPercent)}%`,
        transition: 'width 0.2s, background 0.2s',
      },
      text: {
        color: isNearCapacity ? 'var(--error-amber)' : 'var(--accent-green-dim)',
        fontSize: '0.75rem',
      },
    },
    charCount: {
      textAlign: 'right',
      color: 'var(--text-dim)',
      fontSize: '0.6875rem',
      marginTop: '4px',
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
    encodeBtn: {
      width: '100%',
      background: 'transparent',
      border: '1px solid var(--accent-green)',
      color: 'var(--accent-green)',
      fontFamily: 'var(--font-mono)',
      fontSize: '0.875rem',
      padding: '14px 0',
      cursor: canEncode ? 'pointer' : 'not-allowed',
      letterSpacing: '0.1em',
      opacity: canEncode ? 1 : 0.4,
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
    success: {
      color: 'var(--accent-green)',
      fontSize: '0.8125rem',
      padding: '10px 12px',
      background: 'var(--accent-green-subtle)',
      border: '1px solid var(--border-color)',
    },
  };

  const modeToggleStyle = (active) => ({
    flex: 1,
    background: active ? 'var(--accent-green)' : 'transparent',
    color: active ? 'var(--bg-primary)' : 'var(--accent-green-dim)',
    border: '1px solid var(--accent-green-dim)',
    fontFamily: 'var(--font-mono)',
    fontSize: '0.6875rem',
    padding: '6px 0',
    cursor: 'pointer',
    fontWeight: active ? '700' : '400',
    letterSpacing: '0.1em',
  });

  return (
    <div>
      {/* Input Mode Toggle */}
      <div style={{ display: 'flex', marginBottom: '12px', gap: '0' }}>
        <button
          style={{ ...modeToggleStyle(inputMode === 'upload'), borderRight: 'none' }}
          onClick={() => setInputMode('upload')}
          id="input-mode-upload"
        >
          UPLOAD FILE
        </button>
        <button
          style={modeToggleStyle(inputMode === 'record')}
          onClick={() => setInputMode('record')}
          id="input-mode-record"
        >
          RECORD AUDIO
        </button>
      </div>

      {/* File Upload or Audio Recorder */}
      {inputMode === 'upload' ? (
        <FileUpload
          onFile={handleFile}
          label="DROP AUDIO FILE HERE"
          accept=".wav,.mp3,.ogg,.flac,.aac,.m4a,.wma,.aiff"
        />
      ) : (
        <AudioRecorder onFile={handleFile} />
      )}

      {/* Waveform */}
      <WaveformPreview file={file} />

      {/* Capacity Indicator */}
      {capacity !== null ? (
        <div style={s.capacityBar.container}>
          <div style={s.label}>CAPACITY</div>
          <div style={s.capacityBar.barOuter}>
            <div style={s.capacityBar.barInner} />
          </div>
          <div style={s.capacityBar.text}>
            {messageBytes.toLocaleString()} / {capacity.toLocaleString()} bytes used
          </div>
        </div>
      ) : file && (
        <div style={{ color: 'var(--text-dim)', fontSize: '0.75rem', marginBottom: '16px' }}>
          capacity info unavailable — non-WAV files are converted server-side
        </div>
      )}

      {/* Message Textarea */}
      <div style={s.section}>
        <div style={s.label}>SECRET MESSAGE</div>
        <textarea
          id="encode-message"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="enter your secret message here..."
          rows={5}
        />
        <div style={s.charCount}>
          {messageBytes.toLocaleString()} bytes ({message.length.toLocaleString()} chars)
        </div>
      </div>

      {/* Password Row */}
      <div style={s.passwordRow}>
        <button
          style={s.toggleBtn}
          onClick={() => {
            setUsePassword(!usePassword);
            if (usePassword) setPassword('');
          }}
          id="encode-password-toggle"
        >
          {usePassword ? '[- PASSWORD]' : '[+ PASSWORD]'}
        </button>
        {usePassword && (
          <>
            <input
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="encryption password"
              style={s.passwordInput}
              id="encode-password-input"
            />
            <button
              style={s.showHideBtn}
              onClick={() => setShowPassword(!showPassword)}
              id="encode-password-show"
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
              id={`encode-depth-${n}`}
            >
              {n} bit{n > 1 ? 's' : ''}
            </button>
          ))}
        </div>
        <div style={s.warning}>⚠ remember this value — you need it to decode</div>
      </div>

      {/* Encode Button */}
      <button
        style={s.encodeBtn}
        onClick={handleEncode}
        disabled={!canEncode}
        id="encode-button"
      >
        {loading ? 'ENCODING...' : '[ENCODE & DOWNLOAD]'}
      </button>

      {/* Error Display */}
      {error && (
        <div style={s.error} id="encode-error">
          ERR: {error}
        </div>
      )}

      {/* Success Display */}
      {successFilename && (
        <div style={s.success} id="encode-success">
          ✓ encoded file ready — {successFilename}
        </div>
      )}
    </div>
  );
}
