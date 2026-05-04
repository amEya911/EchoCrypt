import React, { useState } from 'react';
import EncodeTab from './components/EncodeTab.jsx';
import DecodeTab from './components/DecodeTab.jsx';

/**
 * App — Main application shell with tab switcher.
 *
 * Single-page layout with two tabs: Encode and Decode.
 * Features a terminal-style header with blinking cursor.
 */
export default function App() {
  const [activeTab, setActiveTab] = useState('encode');

  const styles = {
    header: {
      padding: '40px 0 0',
      marginBottom: '32px',
    },
    titleRow: {
      display: 'flex',
      alignItems: 'baseline',
      gap: '2px',
      marginBottom: '4px',
    },
    title: {
      fontSize: '1.5rem',
      color: 'var(--accent-green)',
      letterSpacing: '0.2em',
      fontWeight: '400',
    },
    cursor: {
      display: 'inline-block',
      color: 'var(--accent-green)',
      fontSize: '1.5rem',
      animation: 'blink 1s step-end infinite',
      marginLeft: '2px',
    },
    subtitle: {
      color: 'var(--text-dim)',
      fontSize: '0.6875rem',
      letterSpacing: '0.08em',
      marginBottom: '24px',
    },
    tabBar: {
      display: 'flex',
      gap: '0',
      borderBottom: '1px solid var(--border-color)',
    },
    tab: (active) => ({
      background: 'transparent',
      border: 'none',
      borderBottom: active ? '2px solid var(--accent-green)' : '2px solid transparent',
      color: active ? 'var(--accent-green)' : 'var(--text-dim)',
      fontFamily: 'var(--font-mono)',
      fontSize: '0.8125rem',
      padding: '10px 24px',
      cursor: 'pointer',
      letterSpacing: '0.1em',
      transition: 'color 0.2s, border-color 0.2s',
    }),
    content: {
      paddingTop: '24px',
      paddingBottom: '60px',
    },
  };

  return (
    <>
      <header style={styles.header}>
        <div style={styles.titleRow}>
          <h1 style={styles.title}>ECHOCRYPT</h1>
          <span style={styles.cursor}>|</span>
        </div>
        <p style={styles.subtitle}>audio steganography terminal</p>
        <nav style={styles.tabBar}>
          <button
            style={styles.tab(activeTab === 'encode')}
            onClick={() => setActiveTab('encode')}
            id="tab-encode"
          >
            ENCODE
          </button>
          <button
            style={styles.tab(activeTab === 'decode')}
            onClick={() => setActiveTab('decode')}
            id="tab-decode"
          >
            DECODE
          </button>
        </nav>
      </header>

      <main style={styles.content}>
        {activeTab === 'encode' ? <EncodeTab /> : <DecodeTab />}
      </main>
    </>
  );
}
