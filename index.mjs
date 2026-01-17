import express from 'express';
import { createServer } from 'http';
import { watch } from 'chokidar';
import { readFile } from 'fs/promises';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();
const server = createServer(app);

const PORT = 3100;
const TXT_FILE = join(__dirname, 'watch.txt');

// Serve static files (HTML)
app.use(express.static(__dirname));

// Store connected SSE clients
const clients = new Set();

// Broadcast message to all connected SSE clients
function broadcast(data) {
  clients.forEach((client) => {
    if (!client.destroyed) {
      client.write(`data: ${JSON.stringify(data)}\n\n`);
    }
  });
}

// SSE endpoint
app.get('/events', (req, res) => {
  console.log('SSE client connected');

  // Set headers for SSE
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('Access-Control-Allow-Origin', '*');

  // Add client to set
  clients.add(res);

  // Send initial file content if it exists
  readFile(TXT_FILE, 'utf-8')
    .then((content) => {
      res.write(`data: ${JSON.stringify({ type: 'file-content', content })}\n\n`);
    })
    .catch((err) => {
      if (err.code !== 'ENOENT') {
        console.error('Error reading file:', err);
      }
    });

  // Handle client disconnect
  req.on('close', () => {
    console.log('SSE client disconnected');
    clients.delete(res);
    res.end();
  });
});

// Watch for file changes
const watcher = watch(TXT_FILE, {
  persistent: true,
  ignoreInitial: false,
});

watcher.on('change', async () => {
  console.log('File changed, reading content...');
  try {
    const content = await readFile(TXT_FILE, 'utf-8');
    broadcast({ type: 'file-content', content });
  } catch (err) {
    console.error('Error reading file:', err);
    broadcast({ type: 'error', message: 'Failed to read file' });
  }
});

watcher.on('error', (error) => {
  console.error('File watcher error:', error);
});

// Start server
server.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
  console.log(`Watching file: ${TXT_FILE}`);
  console.log('SSE server ready');
});
