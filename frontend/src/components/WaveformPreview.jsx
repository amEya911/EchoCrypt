import React, { useRef, useEffect, useState } from 'react';

/**
 * WaveformPreview — Renders a waveform visualization of a WAV file
 * using the Web Audio API.
 *
 * @param {Object} props
 * @param {File|null} props.file - The WAV file to visualize
 */
export default function WaveformPreview({ file }) {
  const canvasRef = useRef(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!file) {
      setError(null);
      // Clear canvas
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
      return;
    }

    let cancelled = false;

    const renderWaveform = async () => {
      try {
        setError(null);
        const arrayBuffer = await file.arrayBuffer();
        const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

        let audioBuffer;
        try {
          audioBuffer = await audioCtx.decodeAudioData(arrayBuffer.slice(0));
        } catch {
          setError('[waveform unavailable for this format]');
          audioCtx.close();
          return;
        }

        if (cancelled) {
          audioCtx.close();
          return;
        }

        const canvas = canvasRef.current;
        if (!canvas) {
          audioCtx.close();
          return;
        }

        // Set canvas to actual display size for crisp rendering
        const dpr = window.devicePixelRatio || 1;
        const rect = canvas.getBoundingClientRect();
        canvas.width = rect.width * dpr;
        canvas.height = rect.height * dpr;

        const ctx = canvas.getContext('2d');
        ctx.scale(dpr, dpr);

        const width = rect.width;
        const height = rect.height;

        // Get channel data (use first channel)
        const channelData = audioBuffer.getChannelData(0);
        const bucketCount = Math.floor(width);
        const samplesPerBucket = Math.floor(channelData.length / bucketCount);

        // Calculate RMS for each bucket
        const rmsValues = [];
        let maxRms = 0;
        for (let i = 0; i < bucketCount; i++) {
          let sumSq = 0;
          const start = i * samplesPerBucket;
          for (let j = 0; j < samplesPerBucket; j++) {
            const val = channelData[start + j] || 0;
            sumSq += val * val;
          }
          const rms = Math.sqrt(sumSq / samplesPerBucket);
          rmsValues.push(rms);
          if (rms > maxRms) maxRms = rms;
        }

        // Draw
        ctx.clearRect(0, 0, width, height);
        const barWidth = 1;
        const gap = 0;
        const centerY = height / 2;

        for (let i = 0; i < bucketCount; i++) {
          const normalized = maxRms > 0 ? rmsValues[i] / maxRms : 0;
          const barHeight = normalized * (height * 0.8);

          ctx.fillStyle = 'rgba(0, 255, 136, 0.38)';
          ctx.fillRect(
            i * (barWidth + gap),
            centerY - barHeight / 2,
            barWidth,
            barHeight || 1
          );
        }

        audioCtx.close();
      } catch {
        if (!cancelled) {
          setError('[waveform unavailable for this format]');
        }
      }
    };

    renderWaveform();

    return () => {
      cancelled = true;
    };
  }, [file]);

  const styles = {
    container: {
      marginBottom: '16px',
    },
    label: {
      color: 'var(--text-dim)',
      fontSize: '0.6875rem',
      letterSpacing: '0.15em',
      marginBottom: '6px',
      textTransform: 'uppercase',
    },
    canvas: {
      width: '100%',
      height: '80px',
      display: 'block',
      background: 'var(--bg-surface)',
      border: '1px solid var(--border-color)',
    },
    error: {
      color: 'var(--text-dim)',
      fontSize: '0.75rem',
      textAlign: 'center',
      padding: '28px 0',
      background: 'var(--bg-surface)',
      border: '1px solid var(--border-color)',
    },
  };

  if (!file) return null;

  return (
    <div style={styles.container}>
      <div style={styles.label}>WAVEFORM</div>
      {error ? (
        <div style={styles.error}>{error}</div>
      ) : (
        <canvas ref={canvasRef} style={styles.canvas} />
      )}
    </div>
  );
}
