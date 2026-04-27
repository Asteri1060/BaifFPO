import { WebSocketServer, WebSocket } from 'ws';
import http from 'http';
import jwt from 'jsonwebtoken';
import { JWT_SECRET } from './env';
import logger from './logger';

interface AuthenticatedSocket extends WebSocket {
  userId?: string;
  tenantId?: string;
  roles?: string[];
  isAlive?: boolean;
}

let wss: WebSocketServer;
const clients = new Map<string, Set<AuthenticatedSocket>>();

export function initWebSocket(server: http.Server) {
  wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws: AuthenticatedSocket, req) => {
    // Authenticate via query param token
    const url = new URL(req.url || '', `http://${req.headers.host}`);
    const token = url.searchParams.get('token');

    if (!token) {
      ws.close(4001, 'Authentication required');
      return;
    }

    try {
      const decoded = jwt.verify(token, JWT_SECRET) as any;
      ws.userId = decoded.userId;
      ws.tenantId = decoded.tenantId;
      ws.roles = decoded.roles;
      ws.isAlive = true;

      // Track client by tenant
      const tenantId = decoded.tenantId;
      if (!clients.has(tenantId)) {
        clients.set(tenantId, new Set());
      }
      clients.get(tenantId)!.add(ws);

      logger.info(`WebSocket connected: user=${decoded.userId}`);

      ws.on('pong', () => { ws.isAlive = true; });

      ws.on('close', () => {
        clients.get(tenantId)?.delete(ws);
        if (clients.get(tenantId)?.size === 0) {
          clients.delete(tenantId);
        }
      });

    } catch {
      ws.close(4001, 'Invalid token');
    }
  });

  // Heartbeat every 30s
  const interval = setInterval(() => {
    wss.clients.forEach((ws) => {
      const socket = ws as AuthenticatedSocket;
      if (!socket.isAlive) return socket.terminate();
      socket.isAlive = false;
      socket.ping();
    });
  }, 30000);

  wss.on('close', () => clearInterval(interval));

  logger.info('✅ WebSocket server initialized on /ws');
}

/**
 * Broadcast data to all clients in a specific tenant.
 */
export function broadcastToTenant(tenantId: string, event: string, data: any) {
  const tenantClients = clients.get(tenantId);
  if (!tenantClients) return;

  const message = JSON.stringify({ event, data, timestamp: new Date() });
  tenantClients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(message);
    }
  });
}

/**
 * Send data to a specific user.
 */
export function sendToUser(tenantId: string, userId: string, event: string, data: any) {
  const tenantClients = clients.get(tenantId);
  if (!tenantClients) return;

  const message = JSON.stringify({ event, data, timestamp: new Date() });
  tenantClients.forEach((client) => {
    if (client.userId === userId && client.readyState === WebSocket.OPEN) {
      client.send(message);
    }
  });
}
