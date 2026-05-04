import React, { useRef, useState } from 'react';

/**
 * FileUpload — Drag-and-drop + click-to-browse WAV file uploader.
 *
 * @param {Object} props
 * @param {function} props.onFile - Callback receiving the selected File
 * @param {string} [props.accept='.wav'] - Accepted file extensions
 * @param {string} [props.label='DROP WAV FILE HERE'] - Placeholder text
 */
export default function FileUpload({ onFile, accept = '.wav,.mp3,.ogg,.flac,.aac,.m4a,.wma,.aiff', label = 'DROP AUDIO FILE HERE' }) {
  const [dragOver, setDragOver] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const inputRef = useRef(null);

  const handleFile = (file) => {
    if (!file) return;

    // Client-side extension validation based on accept prop
    const ext = '.' + file.name.split('.').pop().toLowerCase();
    const acceptedExts = accept.split(',').map(e => e.trim().toLowerCase());
    if (!acceptedExts.includes(ext)) {
      return;
    }

    setSelectedFile(file);
    onFile(file);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    handleFile(file);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    setDragOver(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    setDragOver(false);
  };

  const handleClick = () => {
    inputRef.current?.click();
  };

  const handleInputChange = (e) => {
    const file = e.target.files[0];
    handleFile(file);
  };

  const formatFileSize = (bytes) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const styles = {
    zone: {
      border: `1px ${dragOver ? 'solid' : 'dashed'} ${dragOver ? 'var(--accent-green)' : 'var(--border-color)'}`,
      background: dragOver ? 'var(--accent-green-subtle)' : 'var(--bg-surface)',
      padding: '32px 24px',
      textAlign: 'center',
      cursor: 'pointer',
      transition: 'border-color 0.2s, background 0.2s',
      marginBottom: '16px',
    },
    prompt: {
      color: 'var(--text-dim)',
      fontSize: '0.8125rem',
      letterSpacing: '0.1em',
    },
    fileInfo: {
      color: 'var(--accent-green)',
      fontSize: '0.8125rem',
    },
    fileName: {
      marginBottom: '4px',
    },
    fileSize: {
      color: 'var(--accent-green-dim)',
      fontSize: '0.75rem',
    },
    subtext: {
      color: 'var(--text-dim)',
      fontSize: '0.6875rem',
      marginTop: '8px',
      opacity: 0.6,
    },
    hiddenInput: {
      display: 'none',
    },
  };

  return (
    <div
      style={styles.zone}
      onDrop={handleDrop}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onClick={handleClick}
      id="file-upload-zone"
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        onChange={handleInputChange}
        style={styles.hiddenInput}
      />

      {selectedFile ? (
        <div style={styles.fileInfo}>
          <div style={styles.fileName}>▸ {selectedFile.name}</div>
          <div style={styles.fileSize}>{formatFileSize(selectedFile.size)}</div>
        </div>
      ) : (
        <>
          <div style={styles.prompt}>{label}</div>
          <div style={styles.subtext}>or click to browse</div>
        </>
      )}
    </div>
  );
}
