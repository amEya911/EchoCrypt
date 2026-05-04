import React, { useState, useRef, useEffect } from 'react';

/**
 * AudioRecorder - Records audio from the microphone using MediaRecorder API.
 * Produces a WAV-compatible file that can be used for steganography encoding.
 *
 * @param {Object} props
 * @param {function} props.onFile - Callback receiving the recorded File object
 */
export default function AudioRecorder({ onFile }) {
  const [recording, setRecording] = useState(false);
  const [duration, setDuration] = useState(0);
  const [recorded, setRecorded] = useState(null); // { file, url, duration }
  const [error, setError] = useState(null);

  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);
  const streamRef = useRef(null);

  // Clean up on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(t => t.stop());
      }
      if (recorded?.url) URL.revokeObjectURL(recorded.url);
    };
  }, [recorded]);

  const startRecording = async () => {
    setError(null);
    setRecorded(null);
    chunksRef.current = [];
    setDuration(0);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          sampleRate: 44100,
          channelCount: 1,
          echoCancellation: false,
          noiseSuppression: false,
        },
      });
      streamRef.current = stream;

      const mediaRecorder = new MediaRecorder(stream, {
        mimeType: MediaRecorder.isTypeSupported('audio/webm;codecs=pcm')
          ? 'audio/webm;codecs=pcm'
          : MediaRecorder.isTypeSupported('audio/webm')
            ? 'audio/webm'
            : undefined,
      });

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };

      mediaRecorder.onstop = () => {
        const mimeType = mediaRecorder.mimeType || 'audio/webm';
        const ext = mimeType.includes('webm') ? 'webm' : 'ogg';
        const blob = new Blob(chunksRef.current, { type: mimeType });
        const file = new File([blob], `recording.${ext}`, { type: mimeType });
        const url = URL.createObjectURL(blob);

        setRecorded({ file, url, duration });
        stream.getTracks().forEach(t => t.stop());
      };

      mediaRecorderRef.current = mediaRecorder;
      mediaRecorder.start(100); // collect data every 100ms
      setRecording(true);

      // Duration timer
      const startTime = Date.now();
      timerRef.current = setInterval(() => {
        setDuration(Math.floor((Date.now() - startTime) / 1000));
      }, 200);

    } catch (err) {
      if (err.name === 'NotAllowedError') {
        setError('microphone access denied. please allow microphone access and try again.');
      } else {
        setError(`could not access microphone: ${err.message}`);
      }
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setRecording(false);
  };

  const useRecording = () => {
    if (recorded?.file) {
      onFile(recorded.file);
    }
  };

  const discardRecording = () => {
    if (recorded?.url) URL.revokeObjectURL(recorded.url);
    setRecorded(null);
    setDuration(0);
  };

  const formatTime = (seconds) => {
    const m = Math.floor(seconds / 60).toString().padStart(2, '0');
    const s = (seconds % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  const s = {
    container: {
      border: '1px solid var(--border-color)',
      background: 'var(--bg-surface)',
      padding: '20px 24px',
      marginBottom: '16px',
    },
    header: {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: recording || recorded ? '16px' : '0',
    },
    label: {
      color: 'var(--text-dim)',
      fontSize: '0.6875rem',
      letterSpacing: '0.15em',
      textTransform: 'uppercase',
    },
    recordBtn: {
      background: 'transparent',
      border: `1px solid ${recording ? 'var(--error-amber)' : 'var(--accent-green)'}`,
      color: recording ? 'var(--error-amber)' : 'var(--accent-green)',
      fontFamily: 'var(--font-mono)',
      fontSize: '0.75rem',
      padding: '6px 16px',
      cursor: 'pointer',
      letterSpacing: '0.05em',
    },
    timer: {
      display: 'flex',
      alignItems: 'center',
      gap: '12px',
    },
    dot: {
      width: '8px',
      height: '8px',
      borderRadius: '50%',
      background: 'var(--error-amber)',
      animation: 'pulse 1.5s ease-in-out infinite',
    },
    time: {
      color: 'var(--error-amber)',
      fontSize: '1.25rem',
      fontFamily: 'var(--font-mono)',
      letterSpacing: '0.1em',
    },
    resultRow: {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    resultInfo: {
      color: 'var(--accent-green)',
      fontSize: '0.8125rem',
    },
    btnGroup: {
      display: 'flex',
      gap: '8px',
    },
    useBtn: {
      background: 'transparent',
      border: '1px solid var(--accent-green)',
      color: 'var(--accent-green)',
      fontFamily: 'var(--font-mono)',
      fontSize: '0.6875rem',
      padding: '6px 12px',
      cursor: 'pointer',
    },
    discardBtn: {
      background: 'transparent',
      border: '1px solid var(--border-color)',
      color: 'var(--text-dim)',
      fontFamily: 'var(--font-mono)',
      fontSize: '0.6875rem',
      padding: '6px 12px',
      cursor: 'pointer',
    },
    audioPreview: {
      width: '100%',
      height: '32px',
      marginTop: '12px',
      filter: 'sepia(1) hue-rotate(80deg) saturate(3) brightness(0.6)',
    },
    error: {
      color: 'var(--error-amber)',
      fontSize: '0.75rem',
      marginTop: '8px',
    },
  };

  return (
    <div style={s.container}>
      <div style={s.header}>
        <span style={s.label}>MICROPHONE</span>
        {!recording && !recorded && (
          <button style={s.recordBtn} onClick={startRecording} id="record-start-btn">
            [REC]
          </button>
        )}
        {recording && (
          <button style={s.recordBtn} onClick={stopRecording} id="record-stop-btn">
            [STOP]
          </button>
        )}
      </div>

      {/* Recording indicator */}
      {recording && (
        <div style={s.timer}>
          <div style={s.dot} />
          <span style={s.time}>{formatTime(duration)}</span>
        </div>
      )}

      {/* Recorded result */}
      {recorded && !recording && (
        <>
          <div style={s.resultRow}>
            <span style={s.resultInfo}>
              recorded {formatTime(recorded.duration)}
            </span>
            <div style={s.btnGroup}>
              <button style={s.useBtn} onClick={useRecording} id="record-use-btn">
                [USE THIS]
              </button>
              <button style={s.discardBtn} onClick={discardRecording} id="record-discard-btn">
                [DISCARD]
              </button>
            </div>
          </div>
          <audio src={recorded.url} controls style={s.audioPreview} />
        </>
      )}

      {error && <div style={s.error}>ERR: {error}</div>}
    </div>
  );
}
