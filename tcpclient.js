// const net = require('net');

// const client = new net.Socket();
// const IMEI = '869630059120422';

// client.connect(4404, '127.0.0.1', () => {
//   console.log('Connected to TCP server');
//   // Device IMEI bhej raha hai
//   client.write(IMEI + '\r\n');
// });

// // Server se jo bhi data aayega
// client.on('data', (data) => {
//   console.log('Server:', data.toString().trim());
// });

// // Connection close ho to
// client.on('close', () => {
//   console.log('TCP connection closed');
// });

