// const net = require('net');
// const http = require('http');
// const WebSocket = require('ws');
// const express = require('express');
// const path = require('path');

// const app = express();
// app.use(express.static(path.join(__dirname, 'public')));
// const server = http.createServer(app);
// const wss = new WebSocket.Server({ server });

// /* ======== Bridge Class ======== */
// class Bridge {
//   constructor(imei, tcpSocket) {
//     this.imei = imei;
//     this.tcpSocket = tcpSocket;
//     this.wsClients = new Set();

//     console.log(`[Bridge] Created for IMEI ${imei}`);

//     tcpSocket.on('data', data => {
//       const msg = data.toString().trim();
//       console.log(`[TCP->WS ${imei}] ${msg}`);
//       this.broadcastToWsClients(`TCP: ${msg}`);
//     });

//     tcpSocket.on('close', () => {
//       console.log(`[Bridge] TCP disconnected for ${imei}`);
//       this.broadcastToWsClients('❌ TCP client disconnected');
//       this.wsClients.forEach(ws => {
//         ws.send('Bridge closed: Disconnected from TCP client');
//         ws.bridge = null;
//         ws.isBoundReady = false;
//       });
//       bridges.delete(this.imei);
//     });

//     tcpSocket.on('error', err => {
//       console.error(`[TCP ${imei}] Error:`, err.message);
//     });
//   }

//   addWsClient(ws) {
//     this.wsClients.add(ws);
//     ws.bridge = this;
//     ws.isBoundReady = true;
//     ws.send(`✅ Binding successful! Start chatting with IMEI ${this.imei}`);
//     console.log(`[Bridge] WS ${ws.deviceId} bound to ${this.imei}`);
//   }

//   removeWsClient(ws) {
//     this.wsClients.delete(ws);
//     ws.bridge = null;
//     ws.isBoundReady = false;
//   }

//   broadcastToWsClients(message) {
//     this.wsClients.forEach(ws => {
//       if (ws.readyState === WebSocket.OPEN) ws.send(message);
//     });
//   }

//   sendToTcp(message) {
//     if (this.tcpSocket && !this.tcpSocket.destroyed) {
//       console.log(`[WS->TCP ${this.imei}] ${message}`);
//       this.tcpSocket.write(message + "\r\n");
//     } else {
//       console.warn(`[Bridge] TCP not connected for ${this.imei}`);
//       this.broadcastToWsClients(`⚠️ TCP disconnected, cannot deliver: ${message}`);
//     }
//   }
// }

// /* ======== Maps ======== */
// const bridges = new Map();        // IMEI -> Bridge
// const imeiToPassword = new Map(); // IMEI -> Password
// const wsClientsByIMEI = new Map();// IMEI -> waiting WS clients

// /* ======== Helpers ======== */
// function genAutoIMEI() {
//   return "AUTO_" + Math.random().toString(36).substr(2, 6).toUpperCase();
// }

// /* ======== WebSocket Server ======== */
// wss.on('connection', ws => {
//   ws.isBoundReady = false;
//   ws.boundIMEI = null;
//   ws.bridge = null;
//   ws.deviceId = 'ws-' + Math.random().toString(36).substr(2, 9);
//   console.log(`[WS] Client connected: ${ws.deviceId}`);

//   ws.on('message', msg => {
//     const messageStr = msg.toString('utf8').trim();

//     if (messageStr.startsWith('BIND:')) {
//       const parts = messageStr.slice(5).split(':');
//       const imei = parts[0]?.trim();
//       const password = parts[1]?.trim();

//       if (!imei || !password) {
//         ws.send('ERROR: Invalid BIND format. Use BIND:<IMEI>:<PASSWORD>');
//         return;
//       }

//       imeiToPassword.set(imei, password);
//       ws.boundIMEI = imei;

//       if (!bridges.has(imei)) {
//         if (!wsClientsByIMEI.has(imei)) wsClientsByIMEI.set(imei, new Set());
//         wsClientsByIMEI.get(imei).add(ws);
//         ws.send(`BOUND to IMEI: ${imei}. Waiting for TCP client...`);
//         console.log(`[WS ${ws.deviceId}] Bound to ${imei}, waiting for TCP`);
//       } else {
//         bridges.get(imei).addWsClient(ws);
//       }
//       return;
//     }

//     if (messageStr.startsWith('MSG:')) {
//       if (!ws.isBoundReady || !ws.bridge) {
//         ws.send('ERROR: You must BIND and wait for TCP client before sending.');
//         return;
//       }
//       const text = messageStr.slice(4).trim();
//       if (text) ws.bridge.sendToTcp(text);
//       return;
//     }

//     ws.send('ERROR: Invalid command. Use BIND:<IMEI>:<PASSWORD> or MSG:<message>');
//   });

//   ws.on('close', () => {
//     console.log(`[WS] Disconnected: ${ws.deviceId}`);
//     if (ws.boundIMEI) {
//       if (ws.bridge) ws.bridge.removeWsClient(ws);
//       if (wsClientsByIMEI.has(ws.boundIMEI)) {
//         wsClientsByIMEI.get(ws.boundIMEI).delete(ws);
//         if (wsClientsByIMEI.get(ws.boundIMEI).size === 0) wsClientsByIMEI.delete(ws.boundIMEI);
//       }
//     }
//   });
// });

// /* ======== TCP Server ======== */
// const tcpServer = net.createServer(socket => {
//   let imei = null;
//   let buffer = '';

//   console.log(`[TCP] Client connected: ${socket.remoteAddress}:${socket.remotePort}`);

//   socket.on('data', data => {
//     buffer += data.toString('utf8');
//     let newlineIndex;

//     while ((newlineIndex = buffer.indexOf('\n')) >= 0) {
//       const line = buffer.slice(0, newlineIndex).trim();
//       buffer = buffer.slice(newlineIndex + 1);

//       console.log(`[TCP RAW] ${line}`);

//       if (!imei) {
//         // अगर पहला data IMEI format का है
//         if (/^\d{14,16}$/.test(line)) {
//           imei = line;
//         } else {
//           imei = genAutoIMEI();
//         }

//         console.log(`[TCP] Using IMEI: ${imei}`);

//         if (bridges.has(imei)) {
//           bridges.get(imei).tcpSocket.destroy();
//           bridges.delete(imei);
//         }

//         const bridge = new Bridge(imei, socket);
//         bridges.set(imei, bridge);

//         if (wsClientsByIMEI.has(imei)) {
//           wsClientsByIMEI.get(imei).forEach(ws => bridge.addWsClient(ws));
//           wsClientsByIMEI.delete(imei);
//         }

//         // अगर पहला line IMEI नहीं था तो उसे भी message broadcast करो
//         if (!/^\d{14,16}$/.test(line) && line.length > 0) {
//           bridge.broadcastToWsClients(`TCP: ${line}`);
//         }
//         continue;
//       }

//       // IMEI पहले से है तो हर message broadcast होगा
//       if (bridges.has(imei)) {
//         bridges.get(imei).broadcastToWsClients(`TCP: ${line}`);
//       }
//     }
//   });

//   socket.on('close', () => {
//     console.log(`[TCP] Disconnected: ${imei || socket.remoteAddress}`);
//     if (imei && bridges.has(imei)) {
//       bridges.get(imei).broadcastToWsClients('❌ TCP disconnected');
//       bridges.delete(imei);
//     }
//   });

//   socket.on('error', err => {
//     console.error(`[TCP] Error: ${err.message}`);
//   });
// });

// /* ======== Start Servers ======== */
// server.listen(4408, () => console.log('✅ HTTP + WS server running on port 4408'));
// tcpServer.listen(4404, () => console.log('✅ TCP server running on port 4404'));



const net = require('net');
const http = require('http');
const WebSocket = require('ws');
const express = require('express');
const path = require('path');

const app = express();
app.use(express.static(path.join(__dirname, 'public')));
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

/* ======== Bridge Class ======== */
class Bridge {
  constructor(imei, tcpSocket) {
    this.imei = imei;
    this.tcpSocket = tcpSocket;
    this.wsClients = new Set();

    console.log(`[Bridge] Created for IMEI ${imei}`);

    tcpSocket.on('data', data => {
      const msg = data.toString().trim();
      console.log(`[TCP->WS ${imei}] ${msg}`);
      this.broadcastToWsClients(`📩 TCP: ${msg}`);
    });

    tcpSocket.on('close', () => {
      console.log(`[Bridge] TCP disconnected for ${imei}`);
      this.broadcastToWsClients('❌ TCP client disconnected');
      this.cleanup();
    });

    tcpSocket.on('error', err => {
      console.error(`[TCP ${imei}] Error:`, err.message);
    });
  }

  addWsClient(ws) {
    this.wsClients.add(ws);
    ws.bridge = this;
    ws.isBoundReady = true;
    ws.send(`✅ IMEI ${this.imei} connected! Start chatting...`);
    console.log(`[Bridge] WS ${ws.deviceId} bound to ${this.imei}`);
  }

  removeWsClient(ws) {
    this.wsClients.delete(ws);
    ws.bridge = null;
    ws.isBoundReady = false;
  }

  broadcastToWsClients(message) {
    this.wsClients.forEach(ws => {
      if (ws.readyState === WebSocket.OPEN) ws.send(message);
    });
  }

  sendToTcp(message) {
    if (this.tcpSocket && !this.tcpSocket.destroyed) {
      console.log(`[WS->TCP ${this.imei}] ${message}`);
      this.tcpSocket.write(message + "\r\n");
    } else {
      this.broadcastToWsClients(`⚠️ TCP disconnected, cannot deliver: ${message}`);
    }
  }

  cleanup() {
    this.wsClients.forEach(ws => {
      ws.send('Bridge closed: TCP client disconnected');
      ws.bridge = null;
      ws.isBoundReady = false;
    });
    bridges.delete(this.imei);
  }
}

/* ======== Maps ======== */
const bridges = new Map();        
const wsClientsByIMEI = new Map();

/* ======== Helpers ======== */
function genAutoIMEI() {
  return "AUTO_" + Math.random().toString(36).substr(2, 6).toUpperCase();
}

/* ======== WebSocket Server ======== */
wss.on('connection', ws => {
  ws.isBoundReady = false;
  ws.boundIMEI = null;
  ws.bridge = null;
  ws.deviceId = 'ws-' + Math.random().toString(36).substr(2, 9);
  console.log(`[WS] Client connected: ${ws.deviceId}`);

  ws.on('message', msg => {
    const messageStr = msg.toString('utf8').trim();

    // BIND:<IMEI>:<PASSWORD>
    if (messageStr.startsWith('BIND:')) {
      const parts = messageStr.slice(5).split(':');
      const imei = parts[0]?.trim();

      if (!imei) {
        ws.send('❌ ERROR: Use BIND:<IMEI>:<PASSWORD>');
        return;
      }

      ws.boundIMEI = imei;

      if (!bridges.has(imei)) {
        if (!wsClientsByIMEI.has(imei)) wsClientsByIMEI.set(imei, new Set());
        wsClientsByIMEI.get(imei).add(ws);
        ws.send(`BOUND to IMEI: ${imei}. Waiting for TCP client...`);
        console.log(`[WS ${ws.deviceId}] Bound to ${imei}, waiting for TCP`);
      } else {
        bridges.get(imei).addWsClient(ws);
      }
      return;
    }

    // MSG:<text>
    if (messageStr.startsWith('MSG:')) {
      if (!ws.isBoundReady || !ws.bridge) {
        ws.send('⚠️ ERROR: You must BIND and wait for TCP client before sending.');
        return;
      }
      const text = messageStr.slice(4).trim();
      if (text) {
        ws.bridge.sendToTcp(text);
        ws.send(`📝 You: ${text}`);
      }
      return;
    }

    ws.send('❌ ERROR: Invalid command. Use BIND:<IMEI>:<PASSWORD> or MSG:<text>');
  });

  ws.on('close', () => {
    console.log(`[WS] Disconnected: ${ws.deviceId}`);
    if (ws.boundIMEI) {
      if (ws.bridge) ws.bridge.removeWsClient(ws);
      if (wsClientsByIMEI.has(ws.boundIMEI)) {
        wsClientsByIMEI.get(ws.boundIMEI).delete(ws);
        if (wsClientsByIMEI.get(ws.boundIMEI).size === 0) {
          wsClientsByIMEI.delete(ws.boundIMEI);
        }
      }
    }
  });
});

/* ======== TCP Server ======== */
const tcpServer = net.createServer(socket => {
  let imei = null;
  let buffer = '';

  console.log(`[TCP] Client connected: ${socket.remoteAddress}:${socket.remotePort}`);

  socket.on('data', data => {
    buffer += data.toString('utf8');
    let newlineIndex;

    while ((newlineIndex = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, newlineIndex).trim();
      buffer = buffer.slice(newlineIndex + 1);

      console.log(`[TCP RAW] ${line}`);

      if (!imei) {
        // First message from TCP must be IMEI
        if (/^\d{14,16}$/.test(line)) {
          imei = line;
        } else {
          imei = genAutoIMEI();
        }

        console.log(`[TCP] Using IMEI: ${imei}`);

        if (bridges.has(imei)) {
          bridges.get(imei).tcpSocket.destroy();
          bridges.delete(imei);
        }

        const bridge = new Bridge(imei, socket);
        bridges.set(imei, bridge);

        if (wsClientsByIMEI.has(imei)) {
          wsClientsByIMEI.get(imei).forEach(ws => bridge.addWsClient(ws));
          wsClientsByIMEI.delete(imei);
        }
        continue;
      }

      // Normal message
      if (bridges.has(imei)) {
        bridges.get(imei).broadcastToWsClients(`📩 TCP: ${line}`);
      }
    }
  });

  socket.on('close', () => {
    console.log(`[TCP] Disconnected: ${imei || socket.remoteAddress}`);
    if (imei && bridges.has(imei)) {
      bridges.get(imei).broadcastToWsClients('❌ TCP disconnected');
      bridges.delete(imei);
    }
  });

  socket.on('error', err => {
    console.error(`[TCP] Error: ${err.message}`);
  });
});

/* ======== Start Servers ======== */
server.listen(4408, () => console.log('✅ HTTP + WS server running on port 4408'));
tcpServer.listen(4404, () => console.log('✅ TCP server running on port 4404'));
