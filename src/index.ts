import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import http from 'http';
import { Server, Socket } from 'socket.io';

import { pool } from './db';

import votacionesRoutes from './routes/votaciones';
import candidatosRoutes from './routes/candidatos';
import votantesRoutes from './routes/votantes';
import votosRoutes from './routes/votos';

dotenv.config();

// -------------------------------
//  Crear app y servidor HTTP
// -------------------------------
const app = express();
const server = http.createServer(app);

// -------------------------------
//  Instancia de WebSockets
// -------------------------------
const io = new Server(server, {
  cors: {
    origin: '*', // Flutter Web permite cualquier origen
  },
});

// -------------------------------
//  Middlewares
// -------------------------------
app.use(cors());

// ⬇⬇⬇⬇⬇ AUMENTAR LÍMITE PARA FOTOS (SOLUCIÓN) ⬇⬇⬇⬇⬇
app.use(express.json({ limit: "30mb" }));
app.use(express.urlencoded({ limit: "30mb", extended: true }));
// ⬆⬆⬆⬆⬆ FIN DE LA SOLUCIÓN — NO SE ELIMINÓ NADA ⬆⬆⬆⬆⬆

// -------------------------------
//  Conexión a Neon
// -------------------------------
pool.connect()
  .then(() => console.log('✅ Conexión exitosa a Neon'))
  .catch(err => console.error('❌ Error de conexión a Neon:', err));

// -------------------------------
//  Rutas
// -------------------------------
app.use('/api/votaciones', votacionesRoutes);
app.use('/api/candidatos', candidatosRoutes);
app.use('/api/votantes', votantesRoutes);
app.use('/api/votos', votosRoutes);

// Ruta de prueba
app.get('/', (req, res) => {
  res.send('Servidor funcionando correctamente 🚀');
});

// -------------------------------
//  WebSockets
// -------------------------------
io.on("connection", (socket: Socket) => {
  console.log("🟢 Cliente conectado:", socket.id);

  socket.on("disconnect", () => {
    console.log("🔴 Cliente desconectado:", socket.id);
  });
});

// -------------------------------
//  Iniciar servidor
// -------------------------------
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`🚀 Servidor escuchando en http://localhost:${PORT}`);
});