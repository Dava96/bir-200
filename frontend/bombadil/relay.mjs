import { createServer } from 'node:net';

let controller;
let nextID = 0;
const connections = new Map();

createServer((socket) => {
  socket.on('error', () => socket.destroy());
  socket.once('data', (chunk) => {
    let header = chunk;
    function readHeader(data) {
      header = data;
      const newline = header.indexOf(10);
      if (newline < 0) {
        socket.once('data', (more) => readHeader(Buffer.concat([header, more])));
        return;
      }
      const command = header.subarray(0, newline).toString();
      if (command === 'CONTROL' && !controller) {
        controller = socket;
        socket.on('close', () => {
          controller = undefined;
        });
        return;
      }
      const id = Number(command);
      const client = connections.get(id);
      if (!client) {
        socket.destroy();
        return;
      }
      connections.delete(id);
      if (newline + 1 < header.length) {
        socket.unshift(header.subarray(newline + 1));
      }
      socket.on('close', () => client.destroy());
      client.on('close', () => socket.destroy());
      client.pipe(socket).pipe(client);
      client.resume();
    }
    readHeader(header);
  });
}).listen(9490, '0.0.0.0');

createServer({ pauseOnConnect: true }, (client) => {
  client.on('error', () => client.destroy());
  if (!controller) {
    client.destroy();
    return;
  }
  const id = ++nextID;
  connections.set(id, client);
  client.once('close', () => connections.delete(id));
  controller.write(`${String(id)}\n`);
}).listen(9491, '127.0.0.1');
