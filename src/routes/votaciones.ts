import express from "express";
import { pool } from "../db";

const router = express.Router();

/**
 * 🟢 Crear nueva votación
 * POST /api/votaciones
 */
router.post("/", async (req, res) => {
  try {
    const { nombre, num_votantes, descripcion } = req.body;

    if (!nombre || !num_votantes) {
      return res.status(400).json({ error: "Faltan datos obligatorios" });
    }

    const result = await pool.query(
      `INSERT INTO votaciones (nombre, num_votantes, descripcion, activa)
       VALUES ($1, $2, $3, false)
       RETURNING *`,
      [nombre, num_votantes, descripcion || null]
    );

    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error("❌ Error al crear votación:", error);
    res.status(500).json({ error: "Error al crear votación" });
  }
});

/**
 * 🟡 Obtener todas las votaciones
 * GET /api/votaciones
 */
router.get("/", async (_req, res) => {
  try {
    const result = await pool.query(
      "SELECT id, nombre, num_votantes, descripcion, activa, fecha_cierre, ganadores FROM votaciones ORDER BY id DESC"
    );
    res.json(result.rows);
  } catch (error) {
    console.error("❌ Error al obtener votaciones:", error);
    res.status(500).json({ error: "Error al obtener votaciones" });
  }
});

/**
 * 🟠 Activar votación (solo una activa a la vez)
 * PUT /api/votaciones/activar/:id
 */
router.put("/activar/:id", async (req, res) => {
  try {
    const { id } = req.params;

    // Desactivar todas
    await pool.query("UPDATE votaciones SET activa = false");

    // Activar solo la seleccionada
    const result = await pool.query(
      "UPDATE votaciones SET activa = true WHERE id = $1 RETURNING *",
      [id]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ error: "Votación no encontrada." });
    }

    res.json({
      mensaje: "Votación activada",
      votacion: result.rows[0],
    });

  } catch (error) {
    console.error("❌ Error al activar votación:", error);
    res.status(500).json({ error: "Error al activar votación" });
  }
});

/**
 * 🔴 Desactivar votación
 * PUT /api/votaciones/desactivar/:id
 */
router.put("/desactivar/:id", async (req, res) => {
  try {
    const { id } = req.params;

    const result = await pool.query(
      "UPDATE votaciones SET activa = false WHERE id = $1 RETURNING *",
      [id]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ error: "Votación no encontrada" });
    }

    res.json({ mensaje: "Votación desactivada" });

  } catch (error) {
    console.error("❌ Error al desactivar votación:", error);
    res.status(500).json({ error: "Error al desactivar votación" });
  }
});

/**
 * 🔐 Cerrar votación (calcular resultados)
 * PUT /api/votaciones/:id/cerrar
 */
router.put("/:id/cerrar", async (req, res) => {
  const { id } = req.params;

  try {
    // Obtener resultados
    const resultados = await pool.query(
      `SELECT c.nombre, COUNT(v.id) AS votos
       FROM votos v
       JOIN candidatos c ON c.id = v.candidato_id
       WHERE v.votacion_id = $1
       GROUP BY c.nombre
       ORDER BY votos DESC`,
      [id]
    );

    // Guardar cierre
    const update = await pool.query(
      `UPDATE votaciones
       SET activa = false,
           fecha_cierre = NOW(),
           ganadores = $1
       WHERE id = $2
       RETURNING *`,
      [JSON.stringify(resultados.rows), id]
    );

    res.json({
      mensaje: "Votación cerrada",
      resultados: resultados.rows,
      votacion: update.rows[0],
    });

  } catch (error) {
    console.error("❌ Error al cerrar votación:", error);
    res.status(500).json({ error: "Error al cerrar votación" });
  }
});

/**
 * 🧾 Obtener resultados
 * GET /api/votaciones/:id/resultados
 */
router.get("/:id/resultados", async (req, res) => {
  const { id } = req.params;

  try {
    const result = await pool.query(
      "SELECT ganadores FROM votaciones WHERE id = $1",
      [id]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ error: "Votación no encontrada" });
    }

    res.json(result.rows[0].ganadores);

  } catch (error) {
    console.error("❌ Error al obtener resultados:", error);
    res.status(500).json({ error: "Error al obtener resultados" });


    router.put('/cerrar/:id', async (req, res) => {
  try {
    const { id } = req.params;

    await pool.query(
      'UPDATE votaciones SET activa = false, fecha_cierre = NOW() WHERE id = $1',
      [id]
    );

    // Emitir evento WebSocket
    req.app.get('io').emit('votacion_cerrada', { votacion_id: id });

    res.json({ mensaje: '🔴 Votación cerrada manualmente' });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'No se pudo cerrar la votación.' });
  }
});

  }
});

router.get('/mostrar_resultados/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const resultados = await pool.query(
      `SELECT c.id, c.nombre, c.imagen,
              COUNT(v.id) AS votos
       FROM candidatos c
       LEFT JOIN votos v
            ON v.candidato_id = c.id
           AND v.votacion_id = $1
       WHERE c.votacion_id = $1
       GROUP BY c.id
       ORDER BY votos DESC`,
      [id]
    );

    res.json(resultados.rows);
  } catch (error) {
    res.status(500).json({ error: 'Error al obtener los resultados' });
  }
});

export default router;