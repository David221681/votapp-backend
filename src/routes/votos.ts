import { Router } from "express";
import { pool } from "../db";

const router = Router();

/**
 * ======================================================
 *  🔹 REGISTRAR VOTO
 * ======================================================
 */
router.post("/", async (req, res) => {
  try {
    const { votante_id, candidato_id, votacion_id } = req.body;

    if (!votante_id || !candidato_id || !votacion_id) {
      return res
        .status(400)
        .json({ error: "Faltan datos obligatorios: votante, candidato o votación." });
    }

    // Verificar si el votante ya votó en esta votación
    const check = await pool.query(
      "SELECT id FROM votos WHERE votante_id = $1 AND votacion_id = $2",
      [votante_id, votacion_id]
    );

    if ((check.rowCount ?? 0) > 0) {
      return res.status(400).json({ error: "Este votante ya votó en esta votación." });
    }

    // Registrar voto
    const result = await pool.query(
      "INSERT INTO votos (votante_id, candidato_id, votacion_id) VALUES ($1, $2, $3) RETURNING *",
      [votante_id, candidato_id, votacion_id]
    );

    res.status(201).json({
      mensaje: "Voto registrado exitosamente",
      voto: result.rows[0],
    });
  } catch (error) {
    console.error("❌ Error al registrar voto:", error);
    res.status(500).json({ error: "Error interno al registrar voto." });
  }
});

/**
 * ======================================================
 *  🔹 OBTENER RESULTADOS DE UNA VOTACIÓN
 * ======================================================
 */
router.get("/resultados/:votacion_id", async (req, res) => {
  try {
    const { votacion_id } = req.params;

    const resultados = await pool.query(
      `
      SELECT 
        c.id AS candidato_id,
        c.nombre AS nombre,
        c.imagen AS imagen,
        COUNT(v.id) AS votos
      FROM candidatos c
      LEFT JOIN votos v 
        ON c.id = v.candidato_id 
        AND v.votacion_id = $1
      WHERE c.votacion_id = $1
      GROUP BY c.id, c.nombre, c.imagen
      ORDER BY votos DESC
    `,
      [votacion_id]
    );

    res.json(resultados.rows);
  } catch (error) {
    console.error("❌ Error al obtener resultados:", error);
    res.status(500).json({ error: "Error interno al obtener resultados." });
  }
});

// 🟢 AUDITORÍA – Ver quién votó a quién
router.get("/auditoria/:votacion_id", async (req, res) => {
  try {
    const { votacion_id } = req.params;

    const result = await pool.query(
      `
      SELECT 
        vts.id AS votante_id,
        vts.nombre AS votante_nombre,
        vts.identificacion,
        vts.iglesia,
        vts.foto AS votante_foto,

        vt.id AS voto_id,
        vt.candidato_id,
        vt.fecha_hora,

        c.nombre AS candidato_nombre,
        c.imagen AS candidato_foto

      FROM votantes vts
      LEFT JOIN votos vt ON vt.votante_id = vts.id AND vt.votacion_id = $1
      LEFT JOIN candidatos c ON c.id = vt.candidato_id
      WHERE vts.votacion_id = $1
      ORDER BY vts.id ASC
      `,
      [votacion_id]
    );

    res.json(result.rows);
  } catch (error) {
    console.error("Error auditoría:", error);
    res.status(500).json({ error: "Error obteniendo auditoría" });
  }
});


export default router;