# EchoCrypt

**Hide secret messages inside audio files using steganography.**

EchoCrypt is a web application that lets you embed hidden text messages into audio files (WAV, MP3, OGG, FLAC, and more) using a technique called Least Significant Bit (LSB) steganography. Messages can optionally be encrypted with AES-256 before embedding, making them virtually undetectable and unreadable without the correct password.

The audio still sounds exactly the same to the human ear. Nobody would know there is a secret message hidden inside.

> **Screenshots go here**
>
> _Encode Tab_ | _Decode Tab_ | _Recording Mode_

---

## Table of Contents

- [How Does It Work](#how-does-it-work)
- [Features](#features)
- [Architecture](#architecture)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
- [Usage Guide](#usage-guide)
- [API Reference](#api-reference)
- [Running Tests](#running-tests)
- [Wire Format Specification](#wire-format-specification)

---

## How Does It Work

### What is Steganography?

Steganography is the practice of hiding information inside something else so that no one even suspects the information exists. Unlike encryption, which scrambles data so it cannot be read, steganography hides data so it cannot be found.

Think of it like writing a message with invisible ink on a postcard. Anyone who intercepts the postcard sees a normal message. But if you know where to look, you can reveal the hidden one.

### What is LSB Steganography?

Digital audio is stored as a long sequence of numbers called **samples**. Each sample represents the loudness of the sound at a specific moment in time. In a 16-bit audio file, each sample is a number between -32768 and 32767.

Here is the key insight: **the last bit of each sample barely affects the sound**. If a sample has a value of 14320, changing it to 14321 or 14319 makes a difference so tiny that no human ear can detect it. But that one bit of change can carry information.

LSB (Least Significant Bit) steganography works by replacing these last bits with the bits of your secret message, one bit at a time, across thousands of audio samples.

#### A Simple Example

Suppose we have 8 audio samples and we want to hide the letter "H" (which is 01001000 in binary):

```
Original samples:   142  187  251  88   33  201  144  99
Binary (last bit):    0    1    1   0    1    1    0   1

Hidden bits:          0    1    0   0    1    0    0   0

Modified samples:   142  187  250  88   33  200  144  98
```

The changes to each sample are at most +1 or -1. The audio sounds identical, but the secret message is now embedded in those last bits.

### What About Encryption?

EchoCrypt adds an optional encryption layer on top of steganography. When you set a password:

1. Your message is first encrypted using **AES-256-GCM**, a military-grade encryption standard
2. A unique key is derived from your password using **PBKDF2** with 200,000 iterations
3. The encrypted data (not the original message) is then hidden in the audio using LSB

This means even if someone discovers that the audio contains hidden data, they still cannot read the message without the correct password.

### End-to-End Flow

```mermaid
graph TD
    A[User types secret message] --> B{Password set?}
    B -->|Yes| C[Encrypt with AES-256-GCM]
    B -->|No| D[Use raw UTF-8 bytes]
    C --> E[Build bit stream with length header]
    D --> E
    E --> F[Read audio samples from file]
    F --> G[Replace LSBs of each sample with message bits]
    G --> H[Write modified samples back to WAV file]
    H --> I[Download encoded audio file]

    style A fill:#0d1117,stroke:#00ff88,color:#00ff88
    style B fill:#0d1117,stroke:#00ff88,color:#00ff88
    style C fill:#0d1117,stroke:#ffaa00,color:#ffaa00
    style D fill:#0d1117,stroke:#4a9060,color:#4a9060
    style E fill:#0d1117,stroke:#00ff88,color:#00ff88
    style F fill:#0d1117,stroke:#00ff88,color:#00ff88
    style G fill:#0d1117,stroke:#00ff88,color:#00ff88
    style H fill:#0d1117,stroke:#00ff88,color:#00ff88
    style I fill:#0d1117,stroke:#00ff88,color:#00ff88
```

```mermaid
graph TD
    A[Upload encoded audio file] --> B[Read audio samples]
    B --> C[Extract LSBs from each sample]
    C --> D[Reconstruct bit stream]
    D --> E[Read 32-bit length header]
    E --> F[Extract payload bytes]
    F --> G{Password provided?}
    G -->|Yes| H[Decrypt with AES-256-GCM]
    G -->|No| I[Decode as UTF-8]
    H --> I
    I --> J[Display decoded message]

    style A fill:#0d1117,stroke:#00ff88,color:#00ff88
    style B fill:#0d1117,stroke:#00ff88,color:#00ff88
    style C fill:#0d1117,stroke:#00ff88,color:#00ff88
    style D fill:#0d1117,stroke:#00ff88,color:#00ff88
    style E fill:#0d1117,stroke:#00ff88,color:#00ff88
    style F fill:#0d1117,stroke:#00ff88,color:#00ff88
    style G fill:#0d1117,stroke:#00ff88,color:#00ff88
    style H fill:#0d1117,stroke:#ffaa00,color:#ffaa00
    style I fill:#0d1117,stroke:#4a9060,color:#4a9060
    style J fill:#0d1117,stroke:#00ff88,color:#00ff88
```

---

## Features

- **LSB Steganography** with configurable bit depth (1 to 4 bits per sample)
- **AES-256-GCM Encryption** with PBKDF2 key derivation (200,000 iterations)
- **Multi-format Audio Support** including WAV, MP3, OGG, FLAC, AAC, M4A, WMA, and AIFF
- **In-browser Audio Recording** using the MediaRecorder API as an alternative to file upload
- **Waveform Visualization** rendered on an HTML5 canvas via the Web Audio API
- **Live Capacity Indicator** that parses WAV headers client-side to show available space
- **24-bit PCM Support** with manual byte packing (numpy has no native int24 type)
- **Full Test Suite** with 19 pytest cases covering round-trips, error handling, and metadata preservation
- **Zero External Steganography Libraries** built from scratch using only numpy and the Python wave module

---

## Architecture

```mermaid
graph LR
    subgraph Frontend["Frontend (React + Vite)"]
        UI[App Shell] --> ET[Encode Tab]
        UI --> DT[Decode Tab]
        ET --> FU[File Upload]
        ET --> AR[Audio Recorder]
        ET --> WP[Waveform Preview]
        DT --> FU2[File Upload]
        DT --> WP2[Waveform Preview]
    end

    subgraph Backend["Backend (FastAPI)"]
        API["/api/encode\n/api/decode\n/api/health"]
        API --> ENC[Encoder Service]
        API --> DEC[Decoder Service]
        ENC --> WU[WAV Utils]
        DEC --> WU
        ENC --> CR[Crypto Service]
        DEC --> CR
        API --> CV[FFmpeg Converter]
    end

    ET -->|"POST /api/encode\n(FormData)"| API
    DT -->|"POST /api/decode\n(FormData)"| API

    style Frontend fill:#0d1117,stroke:#00ff88,color:#00ff88
    style Backend fill:#0d1117,stroke:#00ff88,color:#00ff88
```

---

## Tech Stack

| Layer | Technology | Purpose |
|-------|-----------|---------|
| Backend Framework | FastAPI | REST API with async support |
| Audio Processing | numpy + wave (stdlib) | Sample manipulation and WAV I/O |
| Encryption | pycryptodome | AES-256-GCM encryption |
| Format Conversion | ffmpeg (subprocess) | Convert MP3/OGG/FLAC to WAV |
| Frontend Framework | React 18 | Component-based UI |
| Build Tool | Vite | Fast dev server with HMR |
| Styling | Vanilla CSS | Custom terminal-themed design system |
| Testing | pytest | 19 automated test cases |

---

## Project Structure

```
EchoCrypt/
|
+-- backend/
|   +-- app/
|   |   +-- main.py                 # FastAPI app with CORS and lifespan
|   |   +-- exceptions.py           # Custom exception classes
|   |   +-- routers/
|   |   |   +-- steganography.py    # API endpoints (encode, decode, health)
|   |   +-- services/
|   |       +-- wav_utils.py        # WAV read/write with 8/16/24/32-bit support
|   |       +-- crypto.py           # AES-256-GCM encryption and decryption
|   |       +-- encoder.py          # LSB steganography encoder
|   |       +-- decoder.py          # LSB steganography decoder
|   +-- tests/
|   |   +-- test_steganography.py   # 19 test cases
|   +-- requirements.txt
|
+-- frontend/
|   +-- index.html
|   +-- vite.config.js              # Dev proxy to backend
|   +-- src/
|       +-- App.jsx                 # Tab switcher with blinking cursor header
|       +-- index.css               # Design tokens and scanline overlay
|       +-- components/
|       |   +-- EncodeTab.jsx       # Encode workflow with capacity indicator
|       |   +-- DecodeTab.jsx       # Decode workflow with clipboard copy
|       |   +-- FileUpload.jsx      # Drag-and-drop audio uploader
|       |   +-- AudioRecorder.jsx   # In-browser microphone recorder
|       |   +-- WaveformPreview.jsx # Canvas-based waveform visualization
|       +-- utils/
|           +-- api.js              # Native fetch API client
|
+-- README.md
```

---

## Getting Started

### Prerequisites

- Python 3.10 or later
- Node.js 18 or later
- ffmpeg (for MP3/OGG/FLAC support)

```bash
# Install ffmpeg if you do not have it
brew install ffmpeg
```

### Backend Setup

```bash
cd backend
python -m venv .venv
source .venv/bin/activate       # On Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

The API will be running at `http://localhost:8000`. Interactive docs are available at `http://localhost:8000/docs`.

### Frontend Setup

```bash
cd frontend
npm install
npm run dev
```

The web app will be running at `http://localhost:5173`. All API requests are proxied to the backend automatically.

---

## Usage Guide

### Hiding a Message (Encode)

1. Open `http://localhost:5173` in your browser
2. You will see the **ENCODE** tab by default
3. Choose your audio source:
   - **UPLOAD FILE**: Drag and drop or click to select any audio file
   - **RECORD AUDIO**: Click REC to record from your microphone, then click USE THIS
4. Type your secret message in the text area
5. Optionally click **[+ PASSWORD]** and enter an encryption password
6. Select the **LSB DEPTH** (1 bit is safest, 4 bits gives more capacity)
7. Click **[ENCODE & DOWNLOAD]** to download the encoded WAV file
8. The encoded audio will sound identical to the original

### Extracting a Message (Decode)

1. Switch to the **DECODE** tab
2. Upload the encoded WAV file
3. If the message was encrypted, click **[+ PASSWORD]** and enter the same password
4. Set the **LSB DEPTH** to the same value used during encoding
5. Click **[DECODE]**
6. The hidden message will appear below
7. Click **[COPY]** to copy it to your clipboard

### Important Notes

- The LSB depth must match between encoding and decoding. There is no way to detect what depth was used automatically. Remember the value you chose.
- If you used a password during encoding, you must provide the exact same password during decoding.
- The encoded output is always a WAV file, regardless of the input format. This is because steganography requires uncompressed audio to preserve the hidden bits. Compressed formats like MP3 would destroy the embedded data.

---

## API Reference

### POST /api/encode

Encode a secret message into an audio file.

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| file | File | required | Audio file (WAV, MP3, OGG, FLAC, etc.) |
| message | string | required | Secret text message to hide |
| password | string | "" | Encryption password (empty = no encryption) |
| bits_per_sample | int | 1 | LSB depth from 1 to 4 |

**Response**: WAV file download with `Content-Disposition` header.

### POST /api/decode

Extract a hidden message from an encoded WAV file.

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| file | File | required | Encoded WAV file |
| password | string | "" | Decryption password |
| bits_per_sample | int | 1 | Must match encoding depth |

**Response**: `{ "message": "the decoded secret text" }`

### GET /api/health

Health check endpoint. Returns `{ "status": "ok" }`.

### Error Responses

All errors follow the format `{ "detail": "Human-readable error message" }`.

| HTTP Code | Cause |
|-----------|-------|
| 400 | Invalid audio file, empty message, message too large, unsupported format |
| 413 | File exceeds 200 MB upload limit |
| 422 | Wrong password, wrong bit depth, no hidden message found |

---

## Running Tests

```bash
cd backend
source .venv/bin/activate
pytest tests/ -v
```

The test suite covers:

| Category | Tests | What is verified |
|----------|-------|------------------|
| Round-trip | 9 | ASCII, Unicode, emoji, multi-bit depth, password, stereo, 8-bit PCM |
| Error handling | 8 | Empty message, capacity overflow, non-WAV input, wrong password, wrong depth |
| Metadata | 2 | Sample rate, channels, bit depth, and frame count are preserved after encoding |

---

## Wire Format Specification

### Payload Layout in Audio Samples

The message is stored MSB-first (most significant bit first) per byte:

```
Bits 0-31:     32-bit big-endian unsigned integer (payload byte length)
Bits 32+:      Payload bytes, 8 bits per byte, MSB-first
```

### Encrypted Payload Structure

When a password is used, the payload bytes have this internal layout:

```
Bytes 0-15:    PBKDF2 salt (random)
Bytes 16-31:   GCM nonce (random)
Bytes 32-N:    AES ciphertext
Bytes N-N+15:  GCM authentication tag
```

Total encryption overhead is 48 bytes.

### Multi-bit LSB Packing

When using more than 1 bit per sample, multiple bits from the stream are packed into each sample. Within each chunk of N bits, the first bit from the stream goes into the highest LSB position and the last bit goes into the lowest. This is MSB-first ordering within each chunk.

---

## License

MIT
# EchoCrypt
