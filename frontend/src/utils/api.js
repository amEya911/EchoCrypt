/**
 * API utility functions for EchoCrypt.
 * Uses native fetch — no external HTTP libraries.
 */

/**
 * Encode a secret message into a WAV file.
 *
 * @param {Object} params
 * @param {File} params.file - WAV file to encode into
 * @param {string} params.message - Secret message to hide
 * @param {string} [params.password=''] - Optional encryption password
 * @param {number} [params.bitsPerSample=1] - LSB depth (1–4)
 * @returns {Promise<{blob: Blob, filename: string}>} The encoded WAV blob and filename
 * @throws {Error} With detail message from server on failure
 */
export async function encodeAudio({ file, message, password = '', bitsPerSample = 1 }) {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('message', message);
  formData.append('password', password);
  formData.append('bits_per_sample', String(bitsPerSample));

  const response = await fetch('/api/encode', {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    let detail = response.statusText;
    try {
      const errorBody = await response.json();
      if (errorBody.detail) {
        detail = errorBody.detail;
      }
    } catch {
      // If response has no JSON body, use statusText
    }
    throw new Error(detail);
  }

  // Extract filename from Content-Disposition header
  const disposition = response.headers.get('Content-Disposition') || '';
  let filename = 'encoded.wav';
  const match = disposition.match(/filename="?([^";\n]+)"?/);
  if (match) {
    filename = match[1];
  }

  const blob = await response.blob();

  // Trigger download
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  return { blob, filename };
}

/**
 * Decode a hidden message from a WAV file.
 *
 * @param {Object} params
 * @param {File} params.file - Encoded WAV file
 * @param {string} [params.password=''] - Decryption password
 * @param {number} [params.bitsPerSample=1] - LSB depth used during encoding
 * @returns {Promise<string>} The decoded message
 * @throws {Error} With detail message from server on failure
 */
export async function decodeAudio({ file, password = '', bitsPerSample = 1 }) {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('password', password);
  formData.append('bits_per_sample', String(bitsPerSample));

  const response = await fetch('/api/decode', {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    let detail = response.statusText;
    try {
      const errorBody = await response.json();
      if (errorBody.detail) {
        detail = errorBody.detail;
      }
    } catch {
      // If response has no JSON body, use statusText
    }
    throw new Error(detail);
  }

  const data = await response.json();
  return data.message;
}
